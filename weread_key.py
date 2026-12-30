"""Private WeRead credential for the current Windows user. No browser storage."""

import ctypes as ct
from ctypes import wintypes as win
import os
import re


TARGET = "SavePoint/WeRead"
GENERIC = 1
LOCAL_MACHINE = 2  # Persist across sessions of this Windows user, never roam.
NOT_FOUND = 1168


class Credential(ct.Structure):
    _fields_ = [
        ("flags", win.DWORD), ("kind", win.DWORD), ("target", win.LPWSTR),
        ("comment", win.LPWSTR), ("last_write", win.FILETIME),
        ("size", win.DWORD), ("blob", ct.c_void_p), ("persist", win.DWORD),
        ("count", win.DWORD), ("attributes", ct.c_void_p),
        ("alias", win.LPWSTR), ("user", win.LPWSTR),
    ]


if os.name == "nt":
    api = ct.WinDLL("advapi32", use_last_error=True)
    pointer = ct.POINTER(Credential)
    api.CredReadW.argtypes = [win.LPCWSTR, win.DWORD, win.DWORD, ct.POINTER(pointer)]
    api.CredWriteW.argtypes = [pointer, win.DWORD]
    api.CredDeleteW.argtypes = [win.LPCWSTR, win.DWORD, win.DWORD]
    api.CredFree.argtypes = [ct.c_void_p]
    api.CredFree.restype = None


def read_key():
    if os.name != "nt":
        return os.environ.get("WEREAD_API_KEY", "").strip()
    entry = pointer()
    if not api.CredReadW(TARGET, GENERIC, 0, ct.byref(entry)):
        if ct.get_last_error() == NOT_FOUND:
            return ""
        raise ct.WinError(ct.get_last_error())
    try:
        return ct.string_at(entry.contents.blob, entry.contents.size).decode("utf-16-le")
    finally:
        api.CredFree(entry)


def save_key(value):
    if not value:
        if not api.CredDeleteW(TARGET, GENERIC, 0) and ct.get_last_error() != NOT_FOUND:
            raise ct.WinError(ct.get_last_error())
        return
    if not re.fullmatch(r"wrk-[a-zA-Z0-9_.~-]{10,256}", value):
        raise ValueError("请粘贴微信读书官方页面生成的 API Key。")
    raw = value.encode("utf-16-le")
    buffer = ct.create_string_buffer(raw)
    item = Credential(kind=GENERIC, target=TARGET, user="WeRead", persist=LOCAL_MACHINE,
                      blob=ct.addressof(buffer), size=len(raw))
    try:
        if not api.CredWriteW(ct.byref(item), 0):
            raise ct.WinError(ct.get_last_error())
    finally:
        ct.memset(buffer, 0, len(raw))


def prompt():
    import tkinter as tk
    from tkinter import messagebox, ttk
    import webbrowser

    root = tk.Tk()
    root.title("存档点 · 连接微信读书")
    root.resizable(False, False)
    pane = ttk.Frame(root, padding=24)
    pane.pack()
    ttk.Label(pane, text="连接我的书架", font=("Microsoft YaHei", 16, "bold")).pack(anchor="w")
    ttk.Label(pane, text="请在官方页面生成新密钥，粘贴到下框。请勿发到聊天里。\n"
              "只保存在当前用户的 Windows 凭据管理器，供本机书房读取。").pack(pady=12)
    field = ttk.Entry(pane, show="●", width=47, font=("Consolas", 11))
    field.pack(fill="x")
    controls = ttk.Frame(pane)
    controls.pack(fill="x", pady=(18, 0))

    def update(forget=False):
        if forget and not messagebox.askyesno("断开连接", "移除此电脑上的书房密钥？", parent=root):
            return
        try:
            value = "" if forget else field.get().strip()
            if not value and not forget:
                raise ValueError("请先输入密钥。")
            save_key(value)
        except ValueError as exc:
            messagebox.showwarning("检查输入", str(exc), parent=root)
        except OSError:
            messagebox.showerror("保存失败", "无法访问 Windows 凭据管理器。", parent=root)
        else:
            field.delete(0, "end")
            root.destroy()

    ttk.Button(controls, text="微信读书官网 ↗",
               command=lambda: webbrowser.open("https://weread.qq.com/r/weread-skills")).pack(side="left")
    if read_key():
        ttk.Button(controls, text="移除", command=lambda: update(True)).pack(side="left", padx=6)
    ttk.Button(controls, text="保存到本机", command=update).pack(side="right")
    root.bind("<Return>", lambda _: update())
    root.bind("<Escape>", lambda _: root.destroy())
    root.update_idletasks()
    root.geometry(f"+{(root.winfo_screenwidth()-root.winfo_width())//2}"
                  f"+{(root.winfo_screenheight()-root.winfo_height())//2}")
    root.lift()
    field.focus_set()
    root.mainloop()


if __name__ == "__main__":
    if os.name != "nt":
        raise SystemExit("请在本机环境中配置 WEREAD_API_KEY。")
    prompt()
