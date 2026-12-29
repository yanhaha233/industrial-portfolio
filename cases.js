// Fictional training cases. Each step changes the view of one simulated order.
// Only the step index is persisted, so the task, inventory and SQL always agree.
const start = {
  title: '下发出库单', status: '待下发',
  text: '核对托盘 TP-203 的账面库位 B03 和出库口 D01。下发后，观察库存和任务列表的变化。',
  action: '下发出库单'
};
const assigned = {
  title: '当前任务', status: '执行中',
  text: '单据已离开待下发列表，库存已被 CK-0816 锁定。当前任务里能看到单号和车号了，可以先处理别的事，稍后再看进度。',
  action: '稍后复查 AGV-07'
};
const stalled = {
  title: '车辆停在取货点', status: '执行中',
  text: 'AGV-07 已经在 B03 停了很久，调度系统没有显示告警。下一步你会怎么做？',
  action: '请仓管核实现场', wrong: '直接判定调度故障',
  hint: '仅凭停车时间还无法定位原因。请仓管同时查看货物、车辆和实际点位。'
};
const transit = {
  title: '送往出库口', status: '运输中',
  text: 'AGV-07 已取到目标托盘。原任务继续，等待出库口确认收货。',
  action: '模拟送达 D01'
};
const done = {
  title: '托盘已送达', status: '已完成',
  text: 'TP-203 到达出库口 D01，任务 TS-1038 完成。原库位 B03 已释放。'
};

export const cases = {
  offset: {
    name: '取货停滞', title: 'AGV 到了，为什么没取货？', note: 'pickup',
    steps: [start, assigned, stalled, {
      title: '仓管反馈', status: '执行中',
      text: '人到现场一看，货和点位都对，但托盘摆偏了，车叉不到货。怎样让它继续？',
      action: '确认现场已摆正', wrong: '再下发一张单',
      hint: '原任务仍在执行，库存已经锁定。先核对摆放位置，再检查原任务能否恢复。'
    }, transit, done]
  },
  blocked: {
    name: '人工货占位', title: '人工货占了 AGV 点位，怎么办？', note: 'blocked',
    steps: [start, assigned, stalled, {
      title: '仓管反馈', status: '执行中',
      text: 'B03 上实际放着人工货 TP-901，仓管漏锁了这个点位。原任务要搬的 TP-203 在中转区。',
      action: '人工结束原任务'
    }, {
      title: '选择转库的托盘', status: '人工结束',
      text: '结束任务后，库存仍要单独处理。哪一托需要先转入人工库？',
      action: '转入 TP-203', wrong: '转入 TP-901',
      hint: 'TP-901 已在人工库。看原任务的托盘号，找到需要重新入库的那一托。'
    }, {
      title: '选择新的库位', status: '人工结束',
      text: 'TP-203 已记入人工库。B03 仍有实物占用，本例先锁住这个点位，再把 TP-203 扫到可用的 A03。',
      action: '重新入库到 A03', wrong: '重新入库到 B03',
      hint: '账面空位可能仍被人工货占用。B03 已锁定，请核对可用库位。'
    }, {
      title: '库存已恢复', status: '人工结束',
      text: 'TP-203 已转回 AGV 库 A03，TP-901 仍在人工库。原任务保留人工结束记录，B03 待现场清空后再核实。'
    }]
  },
  normal: {
    name: '正常出库', title: '一张出库单如何走到完成？', note: 'order',
    steps: [start, assigned, transit, done]
  }
};

export function snapshot(key, index) {
  const scenario = cases[key];
  const step = scenario.steps[index];
  const blocked = key === 'blocked';
  const transferred = blocked && index >= 5;
  const restored = blocked && index === 6;
  const dispatched = index > 0;
  const active = dispatched && step.status !== '人工结束' && step !== done;
  const task = {
    task_id: 'TS-1038', order_no: 'CK-0816', pallet_id: 'TP-203',
    vehicle: dispatched ? 'AGV-07' : null, origin: 'B03', status: step.status
  };
  const mainStock = {
    pallet_id: task.pallet_id, area: 'AGV 库', bin: 'B03',
    reserved_by: active ? task.order_no : null
  };
  if (step === done) Object.assign(mainStock, {area: '出库口', bin: 'D01'});
  if (step === transit) Object.assign(mainStock, {area: '运输中', bin: 'AGV-07'});
  if (transferred) Object.assign(mainStock, {area: '人工库', bin: '中转区'});
  if (restored) Object.assign(mainStock, {area: 'AGV 库', bin: 'A03'});

  const inventory = [
    mainStock,
    {pallet_id: 'TP-901', area: '人工库', bin: '人工区甲', reserved_by: null},
    {pallet_id: 'TP-101', area: 'AGV 库', bin: 'A01', reserved_by: null}
  ];
  const tasks = [
    {task_id: 'TS-1036', order_no: 'CK-0815', pallet_id: 'TP-201', vehicle: 'AGV-03', origin: 'B01', status: '已完成'},
    {task_id: 'TS-1037', order_no: 'CK-0815', pallet_id: 'TP-202', vehicle: 'AGV-05', origin: 'B02', status: '已完成'}
  ];
  if (dispatched) tasks.push(task);
  const locations = ['A01', 'A03', 'B03'].map(code => ({
    code, locked: Number(code === 'B03' && transferred),
    pallet_id: inventory.find(row => row.bin === code)?.pallet_id ?? null
  }));
  return {step, task, tasks, inventory, locations};
}
