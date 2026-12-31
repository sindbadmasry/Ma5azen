/**
 * نظام إدارة مخزن الخردة - منطق النظام (الحسابات والصلاحيات)
 * ------------------------------------------------------------
 * يعمل داخل التطبيق نفسه بدون أي سيرفر:
 *  - النظام الأوفلاين (engine.js): الجداول في قاعدة بيانات الجهاز.
 *  - النظام الأونلاين (firebase.js): الجداول في Firestore.
 * الخدمات الخارجية (التخزين، التشفير، الملفات) يوفرها المحرك عبر الكائن HOST.
 */

const SCHEMA_VERSION = '16';

const SHEETS = {
  Warehouses:    ['ID', 'Name', 'Location', 'Cashbox_ID', 'Notes', 'Created_At'],
  Cashboxes:     ['ID', 'Name', 'Warehouse_ID', 'Is_General', 'Opening_Balance', 'Notes', 'Created_At'],
  Materials:     ['ID', 'Name', 'Unit', 'Buy_Price', 'Sell_Price', 'Stock', 'Avg_Cost', 'Min_Stock', 'Notes', 'Created_At', 'Category', 'Packages', 'For_Sorting', 'Extract_Price'],
  Stock:         ['Material_ID', 'Warehouse_ID', 'Qty'],
  // المرتجع: نفس النوع بكمية وقيمة ومدفوع وتكلفة بالسالب ، Return_Of = الفاتورة الأصلية ، Return_Line = سطرها
  Transactions:  ['ID', 'Date', 'Type', 'Party', 'Material_ID', 'Material_Name', 'Gross', 'Tare', 'Qty', 'Unit_Price', 'Total', 'Paid', 'Cost_Total', 'Notes', 'User', 'Warehouse_ID', 'Cashbox_ID', 'Advance_Holder', 'Pack_Name', 'Pack_Factor', 'Pack_Qty', 'Edited_By', 'Edited_At', 'Invoice_ID', 'Truck_No', 'Driver', 'Photos', 'Partner_ID', 'Disc_Qty', 'Disc_Amount', 'Vehicle_ID', 'Return_Of', 'Return_Line'],
  // فواتير تحت المعاينة: البضاعة اتحركت والسعر لسه مش نهائي. Status = معلق ← اعتمد (بقت فاتورة Invoice_ID) أو رجع
  Holds:         ['ID', 'Hold_ID', 'Date', 'Type', 'Party', 'Material_ID', 'Material_Name', 'Gross', 'Tare', 'Qty', 'Unit_Price', 'Total', 'Value', 'Notes', 'User', 'Warehouse_ID', 'Pack_Name', 'Pack_Factor', 'Pack_Qty', 'Truck_No', 'Driver', 'Photos', 'Disc_Qty', 'Disc_Amount', 'Vehicle_ID', 'Status', 'Invoice_ID', 'Reason', 'Decided_By', 'Decided_At', 'Edited_By', 'Edited_At'],
  StockMoves:    ['ID', 'Date', 'Type', 'Material_ID', 'Material_Name', 'From_Warehouse', 'To_Warehouse', 'Qty_Sent', 'Qty_Received', 'Waste_Qty', 'Cost_Value', 'Notes', 'User', 'Pack_Name', 'Pack_Factor', 'Edited_By', 'Edited_At'],
  Payments:      ['ID', 'Date', 'Party', 'Type', 'Amount', 'Notes', 'User', 'Cashbox_ID', 'Advance_Holder', 'Edited_By', 'Edited_At', 'Partner_ID'],
  Expenses:      ['ID', 'Date', 'Description', 'Amount', 'Notes', 'User', 'Cashbox_ID', 'Advance_Holder', 'Warehouse_ID', 'Category', 'Edited_By', 'Edited_At', 'Partner_ID', 'Ref_ID', 'Party', 'Credit', 'In_Cost', 'Rate_Mode', 'Rate', 'Vehicle_ID'],
  Advances:      ['ID', 'Date', 'Holder', 'Type', 'Cashbox_ID', 'Amount', 'Notes', 'User', 'Edited_By', 'Edited_At'],
  CashTransfers: ['ID', 'Date', 'From_Cashbox', 'To_Cashbox', 'Amount', 'Notes', 'User', 'Edited_By', 'Edited_At'],
  // تحويل بين حسابين (مثلاً عميل يدفع لمورد عنا): المحوِّل له، والمحوَّل إليه عليه، بدون أثر على الخزائن
  PartyTransfers: ['ID', 'Date', 'From_Party', 'To_Party', 'Amount', 'Notes', 'User', 'Edited_By', 'Edited_At'],
  Workers:       ['ID', 'Name', 'Job', 'Warehouse_ID', 'Phone', 'Pay_Type', 'Rate', 'Active', 'Opening_Balance', 'Notes', 'Created_At'],
  WorkerTx:      ['ID', 'Date', 'Worker_ID', 'Type', 'Period', 'Days', 'Gross', 'Amount', 'Cashbox_ID', 'Advance_Holder', 'Warehouse_ID', 'Notes', 'User', 'Edited_By', 'Edited_At'],
  Attendance:    ['ID', 'Date', 'Worker_ID', 'Status', 'User'],
  Parties:       ['ID', 'Name', 'Phone', 'Kind', 'Notes', 'Created_At', 'Opening_Balance', 'Credit_Limit', 'Tax_No'],
  // شيكات: وارد من عميل / صادر لمورد — معلق ← اتصرف (دخل/خرج من الخزنة) أو مرتجع (رجع على الطرف)
  // العربيات (اختياري من الإعدادات): Owner = شركة / خارجي ، Owner_Party = الناقل صاحب العربية الخارجية
  Vehicles:      ['ID', 'Name', 'Plate', 'Owner', 'Owner_Party', 'Driver', 'Active', 'Notes', 'Created_At'],
  // ضريبة القيمة المضافة على الفواتير (اختياري من الإعدادات): Kind = مبيعات / مشتريات
  Taxes:         ['ID', 'Date', 'Ref_ID', 'Kind', 'Party', 'Base', 'Rate', 'Amount', 'Paid', 'Cashbox_ID', 'Advance_Holder', 'Partner_ID', 'User'],
  Cheques:       ['ID', 'Date', 'Direction', 'Party', 'Amount', 'Number', 'Bank', 'Due_Date', 'Status', 'Settle_Date', 'Cashbox_ID', 'Notes', 'User', 'Edited_By', 'Edited_At'],
  // الفرز القديم بالدفعات (للقراءة فقط)
  Sorts:         ['ID', 'Batch_ID', 'Date', 'Role', 'Material_ID', 'Material_Name', 'Warehouse_ID', 'Qty', 'Value', 'Waste_Qty', 'Notes', 'User', 'Edited_By', 'Edited_At'],
  // الفرز المستمر: استخلاص نواتج من خلطة مخصصة للفرز (بسعر قائمة الاستخلاص)، ثم تصفية يدوية لكمية اتفرزت
  Extracts:      ['ID', 'Batch_ID', 'Date', 'Source_ID', 'Source_Name', 'Warehouse_ID', 'Material_ID', 'Material_Name', 'Qty', 'Price', 'Value', 'Gain', 'Settle_ID', 'Notes', 'User', 'Edited_By', 'Edited_At'],
  Settlements:   ['ID', 'Date', 'Source_ID', 'Source_Name', 'Warehouse_ID', 'Qty', 'Cost', 'Out_Qty', 'Out_Value', 'Early_Gain', 'Gain', 'Notes', 'User'],
  // جرد الخزنة: Type = عجز / زيادة ، Amount موجب دائماً
  CashCounts:    ['ID', 'Date', 'Cashbox_ID', 'Type', 'Amount', 'Book', 'Actual', 'Notes', 'User', 'Edited_By', 'Edited_At'],
  // شطب وخصم: خصم مسموح / دين معدوم (يقلل اللي على العميل = خسارة) ، خصم مكتسب (يقلل اللي للمورد = مكسب)
  WriteOffs:     ['ID', 'Date', 'Party', 'Type', 'Amount', 'Notes', 'User', 'Edited_By', 'Edited_At'],
  // الأصول الثابتة: الإهلاك قسط ثابت شهري = (التكلفة − الخردة) ÷ العمر بالشهور ، من تاريخ الشراء لحد البيع
  Assets:        ['ID', 'Name', 'Category', 'Purchase_Date', 'Cost', 'Salvage', 'Life_Months', 'Warehouse_ID', 'Opening', 'Status', 'Disposal_Date', 'Disposal_Price', 'Notes', 'Created_At'],
  // فلوس الأصول: شراء (خارج) / بيع (داخل) — من خزنة أو سلفة أو شريك أو آجل على طرف
  AssetTx:       ['ID', 'Date', 'Asset_ID', 'Asset_Name', 'Type', 'Amount', 'Cashbox_ID', 'Advance_Holder', 'Partner_ID', 'Party', 'Credit', 'Notes', 'User', 'Edited_By', 'Edited_At'],
  Partners:      ['ID', 'Name', 'Kind', 'Share', 'Phone', 'Opening_Balance', 'Notes', 'Created_At'],
  PartnerTx:     ['ID', 'Batch_ID', 'Date', 'Partner_ID', 'Type', 'Amount', 'Cashbox_ID', 'Material_ID', 'Material_Name', 'Qty', 'Warehouse_ID', 'Cost_Value', 'Period_From', 'Period_To', 'Notes', 'User', 'Edited_By', 'Edited_At'],
  Prices:        ['ID', 'Date', 'Material_ID', 'Buy_Price', 'Sell_Price', 'User'],
  Periods:       ['ID', 'Closed_At', 'Cutoff', 'Summary', 'User'],
  AuditLog:      ['ID', 'Date', 'User', 'Action', 'Sheet', 'Record_ID', 'Old', 'New'],
  Requests:      ['Ref', 'Date', 'Action', 'User'],
  Users:         ['Username', 'Password_Hash', 'Role', 'Created_At', 'Warehouse_ID', 'Active'],
  // طلبات تعديل/حذف مستنية موافقة صاحب الشركة
  Approvals:     ['ID', 'Date', 'User', 'Action', 'Data', 'Summary', 'Status', 'Decided_By', 'Decided_At', 'Note'],
  Settings:      ['Key', 'Value']
};

/** الجداول التي تحتوي عمليات بتاريخ (تُمسح عند إقفال الفترة) */
const PERIOD_SHEETS = ['Transactions', 'StockMoves', 'Payments', 'Expenses', 'Advances', 'CashTransfers', 'WorkerTx', 'Attendance', 'Sorts', 'PartnerTx', 'PartyTransfers', 'Extracts', 'Settlements', 'CashCounts', 'WriteOffs', 'AssetTx'];
const DATE_COLS = ['Date', 'Created_At', 'Edited_At', 'Closed_At', 'Cutoff', 'Period_From', 'Period_To'];
const READ_ACTIONS = ['ping', 'login', 'getAllData', 'exportAll', 'requestCode', 'getAudit'];
const TOKEN_DAYS = 30;
const STATUS_DAYS = { 'حاضر': 1, 'نصف يوم': 0.5, 'غائب': 0 };

/* ====================== نقاط الدخول ====================== */

/** تنفيذ طلب من التطبيق: { action, data, token, ref, withData } ← نتيجة */
function handle(req) {
  resetCache_();
  req = req || {};
  const action = req.action;
  const data = req.data || {};
  try {
    setup_();

    if (action === 'ping') return ({ success: true, message: 'تم الاتصال بنجاح', time: new Date().toISOString(), app: 'scrap-warehouse', version: SCHEMA_VERSION, company: clean_(settingValue_('Shop_Name')) });
    if (action === 'login') return (login_(data));

    const user = verifyToken_(req.token);
    if (!user) return ({ success: false, error: 'انتهت الجلسة، سجّل الدخول مرة أخرى', authError: true });

    const isWrite = READ_ACTIONS.indexOf(action) < 0;
    // المراقب: يرى كل شيء ولا يعدّل أي بيانات (يغيّر كلمة مروره فقط)
    if (user.role === 'viewer' && (isWrite || ['exportAll', 'requestCode'].indexOf(action) >= 0) && action !== 'changePassword') {
      return ({ success: false, error: 'حساب المراقب للعرض فقط ولا يمكنه تعديل البيانات' });
    }
    // منع تكرار نفس العملية (مثلاً عند إعادة الإرسال بعد انقطاع الإنترنت)
    const ref = clean_(req.ref);
    if (isWrite && ref && readSheet_('Requests').some(r => r.Ref === ref)) {
      const dup = { success: true, duplicate: true };
      if (req.withData) dup.data = getAllData_(user);
      return (dup);
    }

    if (isWrite) {
      const own = ownerOnlyErr_(action, data, user) || permErr_(action, data, user);
      if (own) return { success: false, error: own };
      applyNoPrice_(action, data, user);
      if (needsApproval_(action, data, user)) {
        if ((/^delete/.test(action) || data.ID) && user.role !== 'admin') requireAdmin_(user);
        lockGuard_(action, data);
        const id = requestApproval_(action, data, user);
        if (ref) rememberRequest_(ref, action, user);
        const pend = { success: true, pending: true, id: id, message: 'اتبعت لصاحب الشركة، هتتنفذ لما يوافق' };
        if (req.withData) pend.data = getAllData_(user);
        return pend;
      }
    }
    const result = runAction_(action, data, user);
    if (isWrite && result && result.success) {
      if (ref) rememberRequest_(ref, action, user);
      if (req.withData) result.data = getAllData_(user);
    }
    return (result);
  } catch (err) {
    return { success: false, error: String(err.message || err) };
  }
}


/** تنفيذ إجراء (من الطلب نفسه أو بعد موافقة صاحب الشركة) */
function runAction_(action, data, user) {
  if (READ_ACTIONS.indexOf(action) < 0) lockGuard_(action, data);
  const admin = fn => () => { requireAdmin_(user); return fn(); };
  const seeAll = fn => () => { if (user.role !== 'viewer') requireAdmin_(user); return fn(); };
  const addOrAdminEdit = fn => () => { if (data.ID) requireAdmin_(user); return fn(); };

  const handlers = {
    getAllData:         () => getAllData_(user),
    // الأصناف والأسعار والمخازن والخزائن
    saveMaterial:       admin(() => saveMaterial_(data, user)),
    deleteMaterial:     admin(() => deleteMaterial_(data, user)),
    savePrices:         admin(() => savePrices_(data, user)),
    saveWarehouse:      admin(() => saveWarehouse_(data)),
    deleteWarehouse:    admin(() => deleteWarehouse_(data, user)),
    saveCashbox:        admin(() => saveCashbox_(data)),
    deleteCashbox:      admin(() => deleteCashbox_(data, user)),
    // فواتير البيع والشراء
    saveInvoice:        addOrAdminEdit(() => withCost_(data.ID ? invoiceMats_(data.ID) : [], (Array.isArray(data.lines) ? data.lines : []).map(l => l && l.Material_ID), data.Date, !!data.ID, () => saveInvoice_(data, user))),
    saveTransaction:    addOrAdminEdit(() => saveInvoice_(singleLine_(data), user)),
    deleteInvoice:      admin(() => withCost_(invoiceMats_(data.id), [], null, true, () => deleteInvoice_(data.id, user))),
    deleteTransaction:  admin(() => deleteInvoice_(data.id, user)),
    saveReturn:         admin(() => withCost_([], invoiceMats_(data.Return_Of), null, true, () => saveReturn_(data, user))),
    // فواتير تحت المعاينة
    saveHold:           addOrAdminEdit(() => withCost_(data.ID ? holdMats_(data.ID) : [], (Array.isArray(data.lines) ? data.lines : []).map(l => l && l.Material_ID), data.Date, !!data.ID, () => saveHold_(data, user))),
    decideHold:         admin(() => withCost_(holdMats_(data.id), ((data.invoice || {}).lines || []).map(l => l && l.Material_ID), null, true, () => decideHold_(data, user))),
    deleteHold:         admin(() => withCost_(holdMats_(data.id), [], null, true, () => deleteHold_(data.id, user))),
    uploadPhoto:        () => uploadPhoto_(data, user),
    // نقل / هالك / جرد
    saveStockMove:      addOrAdminEdit(() => { if (data.Type === 'جرد' || data.Type === 'إضافة') requireAdmin_(user); return withCost_(data.ID ? rowMats_('StockMoves', data.ID) : [], [data.Material_ID], data.Date, !!data.ID, () => saveStockMove_(data, user)); }),
    deleteStockMove:    admin(() => withCost_(rowMats_('StockMoves', data.id), [], null, true, () => deleteStockMove_(data, user))),
    // الفرز: القديم بالدفعات للقراءة والحذف فقط، والجديد استخلاص مستمر + تصفية
    saveSort:           admin(() => withCost_(data.ID ? rowMats_('Sorts', data.ID, 'Batch_ID') : [], [data.Source_ID].concat((Array.isArray(data.outputs) ? data.outputs : []).map(o => o && o.Material_ID)), data.Date, !!data.ID || !!data.From_Add, () => saveSort_(data, user))),
    deleteSort:         admin(() => withCost_(rowMats_('Sorts', data.id, 'Batch_ID'), [], null, true, () => deleteSort_(data.id, user))),
    saveExtract:        addOrAdminEdit(() => withCost_(data.ID ? rowMats_('Extracts', data.ID, 'Batch_ID') : [], (Array.isArray(data.outputs) ? data.outputs : []).map(o => o && o.Material_ID), data.Date, !!data.ID, () => saveExtract_(data, user))),
    deleteExtract:      admin(() => withCost_(rowMats_('Extracts', data.id, 'Batch_ID'), [], null, true, () => deleteExtract_(data.id, user))),
    saveSettlement:     admin(() => saveSettlement_(data, user)),
    deleteSettlement:   admin(() => deleteSettlement_(data.id, user)),
    // الشركاء والقروض
    savePartner:        admin(() => savePartner_(data)),
    deletePartner:      admin(() => deletePartner_(data, user)),
    savePartnerTx:      admin(() => withCost_(data.ID ? rowMats_('PartnerTx', data.ID) : [], [data.Material_ID], data.Date, !!data.ID, () => savePartnerTx_(data, user))),
    deletePartnerTx:    admin(() => withCost_(rowMats_('PartnerTx', data.id), [], null, true, () => deletePartnerTx_(data.id, user))),
    distributeProfit:   admin(() => distributeProfit_(data, user)),
    // النقدية
    savePayment:        addOrAdminEdit(() => savePayment_(data, user)),
    deletePayment:      admin(() => deleteById_('Payments', data.id, user)),
    saveCashCount:      admin(() => saveCashCount_(data, user)),
    deleteCashCount:    admin(() => deleteById_('CashCounts', data.id, user)),
    saveWriteOff:       admin(() => saveWriteOff_(data, user)),
    deleteWriteOff:     admin(() => deleteById_('WriteOffs', data.id, user)),
    setEquityBase:      admin(() => setEquityBase_(data, user)),
    saveOpeningCash:    admin(() => saveOpeningCash_(data, user)),
    saveOpeningStock:   admin(() => withCost_([], (Array.isArray(data.rows) ? data.rows : []).map(r => r && r.Material_ID), null, true, () => saveOpeningStock_(data, user))),
    rebuildCosts:       admin(() => rebuildCosts_(data, user)),
    deleteOpeningStock: admin(() => withCost_(openingStockList_().filter(x => String(x.ID) === String(data.id)).map(x => x.Material_ID), [], null, true, () => deleteOpeningStock_(data, user))),
    saveOpenings:       admin(() => saveOpenings_(data, user)),
    saveAsset:          admin(() => saveAsset_(data, user)),
    sellAsset:          admin(() => sellAsset_(data, user)),
    deleteAsset:        admin(() => deleteAsset_(data.id, user)),
    deleteAssetTx:      admin(() => deleteAssetTx_(data.id, user)),
    unsellAsset:        admin(() => unsellAsset_(data.id, user)),
    saveExpense:        addOrAdminEdit(() => saveExpense_(data, user)),
    deleteExpense:      admin(() => { notLinked_(data.id); return deleteById_('Expenses', data.id, user); }),
    saveCashTransfer:   addOrAdminEdit(() => saveCashTransfer_(data, user)),
    deleteCashTransfer: admin(() => deleteById_('CashTransfers', data.id, user)),
    savePartyTransfer:  addOrAdminEdit(() => savePartyTransfer_(data, user)),
    deletePartyTransfer: admin(() => deleteById_('PartyTransfers', data.id, user)),
    saveAdvance:        addOrAdminEdit(() => { if (data.Type === 'صرف') requireAdmin_(user); return saveAdvance_(data, user); }),
    deleteAdvance:      admin(() => deleteById_('Advances', data.id, user)),
    // العمال والرواتب والحضور
    saveWorker:         admin(() => saveWorker_(data)),
    deleteWorker:       admin(() => deleteWorker_(data, user)),
    saveWorkerTx:       addOrAdminEdit(() => { if (data.Type !== 'سلفة') requireAdmin_(user); return saveWorkerTx_(data, user); }),
    deleteWorkerTx:     admin(() => deleteById_('WorkerTx', data.id, user)),
    payPayroll:         admin(() => payPayroll_(data, user)),
    saveAttendance:     () => saveAttendance_(data, user),
    // العملاء والموردين
    saveParty:          () => saveParty_(data, user),
    deleteParty:        admin(() => deleteById_('Parties', data.id, user)),
    // الشيكات
    saveCheque:         addOrAdminEdit(() => saveCheque_(data, user)),
    setChequeStatus:    admin(() => setChequeStatus_(data, user)),
    deleteCheque:       admin(() => deleteById_('Cheques', data.id, user)),
    // العربيات
    saveVehicle:        admin(() => saveVehicle_(data, user)),
    deleteVehicle:      admin(() => deleteVehicle_(data.id, user)),
    // النسخ الاحتياطي والإقفال والسجل
    exportAll:          admin(() => exportAll_()),
    requestCode:        admin(() => requestCode_(data, user)),
    closePeriod:        admin(() => closePeriod_(data, user)),
    restoreAll:         admin(() => restoreAll_(data, user)),
    getAudit:           seeAll(() => getAudit_(data)),
    // الإعدادات والمستخدمين
    saveSetting:        admin(() => saveSetting_(data.key, data.value)),
    setPrivateWh:       admin(() => setPrivateWh_(data, user)),
    setClosedWh:        admin(() => setClosedWh_(data, user)),
    addUser:            admin(() => addUser_(data)),
    updateUser:         admin(() => updateUser_(data, user)),
    deleteUser:         admin(() => deleteUser_(data, user)),
    changePassword:     () => changePassword_(data, user),
    // موافقة صاحب الشركة
    decideApproval:     () => decideApproval_(data, user),
    cancelApproval:     () => cancelApproval_(data, user)
  };

  const fn = handlers[action];
  if (!fn) return { success: false, error: 'إجراء غير معروف: ' + action };
  return fn();
}

/* ====================== الأمان: صاحب الشركة، الموافقات، قفل الفترة ====================== */
const SEC_KEYS = ['Owner_User', 'Approval_On', 'Approval_Limit', 'Lock_Date', 'Perms', 'Private_WH', 'Closed_WH'];
const OWNER_ACTIONS = ['addUser', 'updateUser', 'deleteUser', 'closePeriod', 'restoreAll', 'requestCode', 'setPrivateWh', 'setClosedWh'];
// حاجات بتتنفذ على طول من غير موافقة حتى لو الموافقة شغالة
const FREE_ACTIONS = ['saveAttendance', 'uploadPhoto', 'changePassword', 'decideApproval', 'cancelApproval', 'saveSetting'];
// تعديل/حذف حاجات مهمة حتى من غير ID
const RISKY_ACTIONS = ['rebuildCosts', 'distributeProfit', 'saveOpenings', 'saveOpeningStock', 'saveOpeningCash', 'setEquityBase', 'unsellAsset', 'savePrices', 'saveReturn'];
/* صلاحيات الموظف بالتفصيل (Settings.Perms = { اسم: { deny: [...], noPrice: true } }) — المدير مش بيتقيد */
const PERM_ACTIONS = {
  sell: { n: 'البيع' }, buy: { n: 'الشراء' },
  pay: { n: 'القبض والدفع', a: ['savePayment', 'deletePayment', 'savePartyTransfer', 'deletePartyTransfer', 'saveWriteOff', 'deleteWriteOff'] },
  exp: { n: 'المصروفات', a: ['saveExpense', 'deleteExpense'] },
  move: { n: 'نقل البضاعة والفلوس', a: ['saveStockMove', 'deleteStockMove', 'saveCashTransfer', 'deleteCashTransfer', 'saveAdvance', 'deleteAdvance'] },
  sort: { n: 'الفرز والاستخلاص', a: ['saveSort', 'deleteSort', 'saveExtract', 'deleteExtract', 'saveSettlement', 'deleteSettlement'] },
  workers: { n: 'العمال والرواتب', a: ['saveWorker', 'deleteWorker', 'saveWorkerTx', 'deleteWorkerTx', 'payPayroll', 'saveAttendance'] },
  cheque: { n: 'الشيكات', a: ['saveCheque', 'deleteCheque'] }
};
function userPerms_(user) {
  if (!user || user.role === 'admin') return null;
  try { const all = JSON.parse(settingValue_('Perms') || '{}'); return all[user.username] || null; } catch (e) { return null; }
}
function permErr_(action, data, user) {
  const p = userPerms_(user); if (!p || !Array.isArray(p.deny)) return '';
  let key = '';
  if (action === 'saveInvoice' || action === 'saveTransaction' || action === 'saveHold') key = data.Type === 'بيع' ? 'sell' : 'buy';
  else if (action === 'deleteInvoice' || action === 'deleteTransaction') { const t = findById_('Transactions', data.id) || readSheet_('Transactions').find(x => String(x.Invoice_ID) === String(data.id)); key = t ? (t.Type === 'بيع' ? 'sell' : 'buy') : ''; }
  else Object.keys(PERM_ACTIONS).forEach(k => { if ((PERM_ACTIONS[k].a || []).indexOf(action) >= 0) key = k; });
  return key && p.deny.indexOf(key) >= 0 ? 'مش مسموح لك بـ ' + PERM_ACTIONS[key].n + ' — كلّم المدير' : '';
}
/* «من غير أسعار»: فواتير الموظف بتتسجل بسعر القائمة، مهما بعت */
function applyNoPrice_(action, data, user) {
  const p = userPerms_(user); if (!p || !p.noPrice || ['saveInvoice', 'saveTransaction', 'saveHold'].indexOf(action) < 0) return;
  const sale = data.Type === 'بيع';
  const fix = l => { const m = findById_('Materials', l.Material_ID); if (m) { l.Unit_Price = num_(sale ? m.Sell_Price : m.Buy_Price); l.Disc_Amount = ''; } };
  if (Array.isArray(data.lines)) data.lines.forEach(fix); else fix(data);
}
function ownerUser_() { return clean_(settingValue_('Owner_User')); }
function isOwner_(user) { const o = ownerUser_(); return o ? o === user.username : user.role === 'admin'; }
function ownerOnlyErr_(action, data, user) {
  if (!ownerUser_() || isOwner_(user)) return '';
  if (OWNER_ACTIONS.indexOf(action) >= 0 || (action === 'saveSetting' && SEC_KEYS.indexOf(clean_(data.key)) >= 0)) return 'العملية دي لصاحب الشركة بس';
  return '';
}
function approvalAmount_(action, data) {
  if (action === 'decideHold') return data.ok && data.invoice ? approvalAmount_('saveInvoice', data.invoice) : 0;
  if (Array.isArray(data.lines)) return data.lines.reduce((s, l) => s + Math.abs(num_(l && l.Qty) * num_(l && l.Unit_Price)), 0);
  return Math.max(Math.abs(num_(data.Amount)), Math.abs(num_(data.Gross)), Math.abs(num_(data.Total)));
}
function needsApproval_(action, data, user) {
  if (clean_(settingValue_('Approval_On')) !== 'نعم' || !ownerUser_() || isOwner_(user)) return false;
  if (FREE_ACTIONS.indexOf(action) >= 0 || READ_ACTIONS.indexOf(action) >= 0) return false;
  if (/^delete/.test(action) || RISKY_ACTIONS.indexOf(action) >= 0 || action === 'setChequeStatus' || action === 'decideHold') return true;
  // تعديل بيانات عميل/مورد عادي، إلا لو بيغيّر الرصيد الافتتاحي أو حد الائتمان
  if (action === 'saveParty') {
    const old = clean_(data.ID) && findById_('Parties', data.ID);
    return !!old && ((data.Opening_Balance !== undefined && round_(num_(data.Opening_Balance), 2) !== round_(num_(old.Opening_Balance), 2)) || (data.Credit_Limit !== undefined && num_(data.Credit_Limit) !== num_(old.Credit_Limit)));
  }
  if (/^save/.test(action) && clean_(data.ID)) return true;
  const limit = num_(settingValue_('Approval_Limit'));
  return limit > 0 && approvalAmount_(action, data) >= limit;
}
const APPROVAL_NAMES = { Return: 'مرتجع فاتورة', Hold: 'فاتورة تحت المعاينة', Invoice: 'فاتورة', Transaction: 'فاتورة', StockMove: 'حركة مخزن', Sort: 'فرز', Extract: 'استخلاص', Settlement: 'تصفية', Partner: 'شريك', PartnerTx: 'حركة شريك',
  Payment: 'سند', CashCount: 'جرد خزنة', WriteOff: 'شطب', Expense: 'مصروف', CashTransfer: 'تحويل خزنة', PartyTransfer: 'تحويل بين حسابين', Advance: 'سلفة/عهدة',
  Worker: 'عامل', WorkerTx: 'حركة عامل', Material: 'صنف', Cheque: 'شيك', Vehicle: 'عربية', Warehouse: 'مخزن', Cashbox: 'خزنة', Asset: 'أصل', AssetTx: 'حركة أصل', Party: 'عميل/مورد', OpeningStock: 'بضاعة أول المدة' };
function approvalSummary_(action, data) {
  const m = /^(save|delete)(\w+)$/.exec(action);
  const verb = !m ? '' : m[1] === 'delete' ? 'حذف' : clean_(data.ID) ? 'تعديل' : 'إضافة';
  const what = m ? (APPROVAL_NAMES[m[2]] || m[2]) : ({ decideHold: data.ok ? 'اعتماد فاتورة تحت المعاينة' : 'رجوع بضاعة تحت المعاينة', rebuildCosts: 'إعادة حساب التكلفة', distributeProfit: 'توزيع أرباح', unsellAsset: 'إلغاء بيع أصل', setChequeStatus: 'تغيير حالة شيك', savePrices: 'تعديل أسعار', setEquityBase: 'اعتماد رأس المال' }[action] || action);
  const who = clean_(data.Party || data.Description || data.Holder || data.Name || data.Material_Name || '');
  const amt = approvalAmount_(action, data);
  return [verb, what, who, amt ? '(' + round_(amt, 2) + ')' : ''].filter(Boolean).join(' ');
}
function requestApproval_(action, data, user) {
  const json = JSON.stringify(data);
  if (json.length > 45000) throw new Error('العملية كبيرة ومحتاجة موافقة — خلّي صاحب الشركة يعملها بنفسه');
  const id = newId_('APR');
  appendObj_('Approvals', { ID: id, Date: new Date(), User: user.username, Action: action, Data: json, Summary: approvalSummary_(action, data), Status: 'معلق' });
  return id;
}
function decideApproval_(data, user) {
  if (!isOwner_(user) || user.role !== 'admin') throw new Error('الموافقة لصاحب الشركة بس');
  const a = findById_('Approvals', data.id);
  if (!a) throw new Error('الطلب غير موجود');
  if (a.Status !== 'معلق') throw new Error('الطلب ده اتقرر قبل كده');
  if (!data.ok) {
    updateRow_('Approvals', a._row, { Status: 'مرفوض', Decided_By: user.username, Decided_At: new Date(), Note: clean_(data.note) });
    return { success: true };
  }
  const u = findById_('Users', a.User, 'Username');
  const role = u ? normRole_(u.Role) : 'worker';
  const requester = { username: String(a.User), role: role, warehouse: role === 'worker' && u ? clean_(u.Warehouse_ID) : '' };
  let payload;
  try { payload = JSON.parse(a.Data); } catch (e) { throw new Error('بيانات الطلب تالفة'); }
  const res = runAction_(a.Action, payload, requester);
  if (!res || !res.success) throw new Error('ماتنفذتش: ' + (res && res.error || 'خطأ'));
  updateRow_('Approvals', findById_('Approvals', data.id)._row, { Status: 'موافق', Decided_By: user.username, Decided_At: new Date(), Note: clean_(data.note) });
  audit_(user, 'موافقة', 'Approvals', a.ID, null, { Summary: a.Summary, User: a.User });
  return { success: true };
}
function cancelApproval_(data, user) {
  const a = findById_('Approvals', data.id);
  if (!a) throw new Error('الطلب غير موجود');
  if (String(a.User) !== user.username && !isOwner_(user)) throw new Error('مش طلبك');
  if (a.Status !== 'معلق') throw new Error('الطلب ده اتقرر قبل كده');
  updateRow_('Approvals', a._row, { Status: 'ملغي', Decided_By: user.username, Decided_At: new Date() });
  return { success: true };
}
/* قفل الفترة: محدش يضيف أو يعدّل أو يحذف عملية بتاريخ لحد يوم القفل */
const LOCK_SHEETS = { Return: ['Transactions', 'Invoice_ID'], Hold: ['Holds', 'Hold_ID'], Invoice: ['Transactions', 'Invoice_ID'], Transaction: ['Transactions', 'ID'], StockMove: ['StockMoves'], Sort: ['Sorts', 'Batch_ID'], Extract: ['Extracts', 'Batch_ID'],
  Settlement: ['Settlements'], PartnerTx: ['PartnerTx', 'Batch_ID'], Payment: ['Payments'], CashCount: ['CashCounts'], WriteOff: ['WriteOffs'], Expense: ['Expenses'], CashTransfer: ['CashTransfers'],
  PartyTransfer: ['PartyTransfers'], Advance: ['Advances'], WorkerTx: ['WorkerTx'], AssetTx: ['AssetTx'], Attendance: ['Attendance'], Cheque: ['Cheques'] };
const LOCK_OPENINGS = ['saveOpenings', 'saveOpeningStock', 'deleteOpeningStock', 'saveOpeningCash', 'setEquityBase'];
function lockGuard_(action, data) {
  const lock = dayKey_(settingValue_('Lock_Date'));
  if (!lock) return;
  const err = () => { throw new Error('الفترة لحد ' + lock + ' مقفولة، ومفيش إضافة أو تعديل أو حذف فيها. صاحب الشركة يقدر يفتحها من الإعدادات ← الأمان'); };
  if (LOCK_OPENINGS.indexOf(action) >= 0) err();
  if (action === 'setChequeStatus') { if (data.Settle_Date && dayKey_(data.Settle_Date) <= lock) err(); const c = findById_('Cheques', data.id); if (c && c.Settle_Date && dayKey_(c.Settle_Date) <= lock) err(); return; }
  if (action === 'decideHold') { if (data.ok && data.invoice && data.invoice.Date && dayKey_(data.invoice.Date) <= lock) err(); return; }
  const m = /^(save|delete)(\w+)$/.exec(action);
  if (!m || !LOCK_SHEETS[m[2]]) return;
  if (data.Date && dayKey_(data.Date) <= lock) err();
  const id = clean_(m[1] === 'delete' ? (data.id || data.ID) : data.ID);
  if (!id) return;
  const [sheet, key] = LOCK_SHEETS[m[2]];
  readSheet_(sheet).filter(r => String(r.ID) === id || (key && String(r[key]) === id)).forEach(r => { if (dayKey_(r.Date) <= lock) err(); });
}

/* ====================== أدوات عامة + ذاكرة مؤقتة لكل طلب ====================== */

let CACHE_ = {}, HEAD_ = {};
function resetCache_() { CACHE_ = {}; HEAD_ = {}; STOCK_TOUCH_ = {}; }
var STOCK_TOUCH_ = {};
function invalidate_(name) { delete CACHE_[name]; }

function sheet_(name) {
  return HOST.db.getSheetByName(name);
}

function headers_(name) {
  if (HEAD_[name]) return HEAD_[name];
  const sh = sheet_(name);
  HEAD_[name] = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  return HEAD_[name];
}

function cell_(h, v) {
  if (v === undefined || v === null) return '';
  if (DATE_COLS.indexOf(h) >= 0 && typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v)) {
    const d = new Date(v);
    if (!isNaN(d)) return d;
  }
  return v;
}

/** يقرأ الجدول مرة واحدة لكل طلب (يُعاد قراءته بعد أي كتابة) */
function readSheet_(name) {
  if (CACHE_[name]) return CACHE_[name];
  const values = sheet_(name).getDataRange().getValues();
  const out = [];
  if (values.length >= 2) {
    const headers = values[0];
    values.slice(1).forEach((row, i) => {
      if (row.every(v => v === '' || v === null)) return;
      const obj = { _row: i + 2 };
      headers.forEach((h, j) => {
        if (!h) return;
        let v = row[j];
        if (v instanceof Date) v = v.toISOString();
        obj[h] = v;
      });
      out.push(obj);
    });
  }
  CACHE_[name] = out;
  return out;
}

function appendObj_(name, obj) {
  const headers = headers_(name);
  sheet_(name).appendRow(headers.map(h => cell_(h, obj[h])));
  invalidate_(name);
}

function updateRow_(name, rowNum, obj) {
  const headers = headers_(name);
  const range = sheet_(name).getRange(rowNum, 1, 1, headers.length);
  const current = range.getValues()[0];
  range.setValues([headers.map((h, j) => obj[h] === undefined ? current[j] : cell_(h, obj[h]))]);
  invalidate_(name);
}

function deleteRow_(name, rowNum) {
  sheet_(name).deleteRow(rowNum);
  invalidate_(name);
}

function rewriteRows_(name, rows) {
  const sh = sheet_(name);
  const headers = headers_(name);
  const last = sh.getLastRow();
  if (last > 1) sh.getRange(2, 1, last - 1, headers.length).clearContent();
  if (rows.length) {
    sh.getRange(2, 1, rows.length, headers.length).setValues(rows.map(o => headers.map(h => cell_(h, o[h]))));
  }
  invalidate_(name);
}

function findById_(name, id, key) {
  key = key || 'ID';
  return readSheet_(name).find(r => String(r[key]) === String(id));
}

function deleteById_(name, id, user) {
  const row = findById_(name, id);
  if (!row) throw new Error('السجل غير موجود');
  if (user) audit_(user, 'حذف', name, id, row, null);
  deleteRow_(name, row._row);
  return { success: true };
}

/* رقم سجل جديد: البادئة + الوقت + رقم عشوائي.
   رقمين زي بعض معناهم سجل بيمسح التاني (الأونلاين بيحفظ كل صف باسم رقمه)، فاللي اتعمل في نفس الثانية على الجهاز ده
   مابيتكررش أبداً (حضور كل العمال، نسخ أصناف...)، و6 أرقام عشوائية لجهازين بيسجلوا في نفس الثانية */
let IDS_ = { at: '', used: {} };
function newId_(prefix) {
  const at = HOST.formatDate(new Date(), 'GMT', 'yyMMddHHmmss');
  if (IDS_.at !== at) IDS_ = { at: at, used: {} };
  let n = Math.floor(Math.random() * 900000);
  while (IDS_.used[prefix + n]) n = (n + 1) % 900000;
  IDS_.used[prefix + n] = true;
  return prefix + '-' + at + '-' + (100000 + n);
}

function num_(v) {
  const n = Number(v);
  return isNaN(n) ? 0 : n;
}

function round_(n, d) {
  const p = Math.pow(10, d === undefined ? 3 : d);
  return Math.round(n * p) / p;
}

function clean_(v) {
  return String(v === undefined || v === null ? '' : v).trim();
}

function dateOf_(v) {
  if (!v) return new Date();
  const d = new Date(v);
  return isNaN(d) ? new Date() : d;
}

/** يوم بدون وقت (منتصف اليوم لتفادي فروق التوقيت) */
function dayOf_(v) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean_(v));
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0);
  return dateOf_(v);
}

/** تاريخ اليوم بصيغة yyyy-MM-dd (بتوقيت الشيت) */
function dayKey_(v) {
  if (!v) return '';
  const t = clean_(v);
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  const d = new Date(v);
  return isNaN(d) ? '' : HOST.formatDate(d, tz_(), 'yyyy-MM-dd');
}

function tz_() {
  return HOST.tz() || 'GMT';
}

function stamp_(obj, opts, prefix, user) {
  opts = opts || {};
  obj.ID = opts.id || newId_(prefix);
  obj.User = opts.user || user.username;
  if (opts.editedBy) { obj.Edited_By = opts.editedBy; obj.Edited_At = opts.editedAt || new Date(); }
  return obj;
}

function rememberRequest_(ref, action, user) {
  appendObj_('Requests', { Ref: ref, Date: new Date(), Action: action, User: user.username });
  const rows = readSheet_('Requests');
  if (rows.length > 3000) rewriteRows_('Requests', rows.slice(-1500));
}

/* ====================== سجل التعديلات والحذف ====================== */

function plain_(o) {
  if (!o) return '';
  if (Array.isArray(o)) return JSON.stringify(o.map(x => plain_(x) ? JSON.parse(plain_(x)) : null));
  const c = {};
  Object.keys(o).forEach(k => { if (k !== '_row' && o[k] !== '' && o[k] !== undefined && o[k] !== null) c[k] = o[k] instanceof Date ? o[k].toISOString() : o[k]; });
  return JSON.stringify(c);
}

function audit_(user, action, sheetName, recordId, oldObj, newObj) {
  appendObj_('AuditLog', {
    ID: newId_('LOG'), Date: new Date(), User: user.username, Action: action, Sheet: sheetName,
    Record_ID: String(recordId || ''), Old: plain_(oldObj).slice(0, 45000), New: plain_(newObj).slice(0, 45000)
  });
}

function getAudit_(data) {
  const limit = Math.min(num_(data.limit) || 300, 2000);
  // ids: تاريخ سجل معين (صفحة السجل)
  const ids = Array.isArray(data.ids) ? data.ids.map(String) : null;
  const rows = readSheet_('AuditLog').filter(r => !ids || ids.indexOf(String(r.Record_ID)) >= 0);
  return { success: true, rows: strip_(rows.slice(-limit).reverse()) };
}

/* ====================== التهيئة والترحيل ====================== */

function setup_() {
  const props = HOST.props;
  if (!props.get('TOKEN_SECRET')) props.set('TOKEN_SECRET', HOST.uuid() + HOST.uuid());
  const ss = HOST.db;
  const allExist = Object.keys(SHEETS).every(n => ss.getSheetByName(n));
  if (allExist && props.get('SCHEMA_VERSION') === SCHEMA_VERSION) return;

  Object.keys(SHEETS).forEach(name => {
    let sh = ss.getSheetByName(name);
    if (!sh) {
      sh = ss.insertSheet(name);
      sh.getRange(1, 1, 1, SHEETS[name].length).setValues([SHEETS[name]]);
      return;
    }
    const existing = sh.getLastColumn() > 0 ? sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0] : [];
    const missing = SHEETS[name].filter(h => existing.indexOf(h) < 0);
    if (missing.length) {
      sh.getRange(1, existing.length + 1, 1, missing.length).setValues([missing]);
    }
  });
  resetCache_();

  if (sheet_('Users').getLastRow() < 2) {
    appendObj_('Users', { Username: 'admin', Password_Hash: hash_('admin'), Role: 'admin', Created_At: new Date() });
  }

  if (!readSheet_('Cashboxes').find(c => c.Is_General === 'نعم')) {
    const opening = readSheet_('Settings').find(s => s.Key === 'Opening_Cash');
    appendObj_('Cashboxes', { ID: 'CB-GENERAL', Name: 'الخزنة العامة', Warehouse_ID: '', Is_General: 'نعم', Opening_Balance: opening ? num_(opening.Value) : 0, Notes: '', Created_At: new Date() });
  }

  if (sheet_('Warehouses').getLastRow() < 2) {
    appendObj_('Cashboxes', { ID: 'CB-MAIN', Name: 'خزنة المخزن الرئيسي', Warehouse_ID: 'WH-MAIN', Is_General: '', Opening_Balance: 0, Notes: '', Created_At: new Date() });
    appendObj_('Warehouses', { ID: 'WH-MAIN', Name: 'المخزن الرئيسي', Location: '', Cashbox_ID: 'CB-MAIN', Notes: '', Created_At: new Date() });
  }

  if (sheet_('Stock').getLastRow() < 2) {
    const mainWh = mainWarehouseId_();
    readSheet_('Materials').forEach(m => {
      if (num_(m.Stock) !== 0) appendObj_('Stock', { Material_ID: m.ID, Warehouse_ID: mainWh, Qty: num_(m.Stock) });
    });
  }

  props.set('SCHEMA_VERSION', SCHEMA_VERSION);
}

function mainWarehouseId_() {
  const all = readSheet_('Warehouses');
  const main = all.find(w => w.ID === 'WH-MAIN') || all[0];
  return main ? main.ID : '';
}

function generalCashboxId_() {
  const g = readSheet_('Cashboxes').find(c => c.Is_General === 'نعم');
  return g ? g.ID : '';
}

/* ====================== المصادقة والصلاحيات ====================== */

function hash_(text) {
  return HOST.sha256Hex('scrap::' + text);
}

function sign_(payload) {
  return HOST.hmacB64url(payload, HOST.props.get('TOKEN_SECRET'));
}

function makeToken_(username, role) {
  const exp = Date.now() + TOKEN_DAYS * 24 * 3600 * 1000;
  const payload = HOST.b64url(JSON.stringify({ u: username, r: role, e: exp }));
  return payload + '.' + sign_(payload);
}

function verifyToken_(token) {
  if (!token || token.indexOf('.') < 0) return null;
  const parts = token.split('.');
  if (sign_(parts[0]) !== parts[1]) return null;
  let data;
  try {
    data = JSON.parse(HOST.unb64url(parts[0]));
  } catch (e) { return null; }
  if (!data.e || data.e < Date.now()) return null;
  const u = findById_('Users', data.u, 'Username');
  if (!u || u.Active === 'لا') return null;
  return { username: String(u.Username), role: normRole_(u.Role), warehouse: clean_(u.Warehouse_ID) };
}

/** الأدوار: admin مدير، viewer مراقب (عرض فقط لكل البيانات)، worker موظف */
function normRole_(r) {
  return r === 'admin' || r === 'viewer' ? r : 'worker';
}

function requireAdmin_(user) {
  if (user.role !== 'admin') throw new Error('هذه العملية متاحة للمدير فقط');
}

/** المخازن المسموحة للمستخدم (null = كل المخازن) */
function allowedWh_(user) {
  return user.role !== 'worker' || !user.warehouse ? null : [user.warehouse];
}

function checkWh_(user, whId) {
  const allowed = allowedWh_(user);
  if (allowed && allowed.indexOf(String(whId)) < 0) throw new Error('غير مسموح لك بالتعامل على هذا المخزن');
}

/** الموظف المقيّد بمخزن يتعامل على خزنة مخزنه فقط، أو على عهدته الشخصية */
function checkMoney_(user, money) {
  if (money.Partner_ID) { requireAdmin_(user); return; }
  const allowed = allowedWh_(user);
  if (!allowed) return;
  if (money.Advance_Holder) {
    if (money.Advance_Holder !== user.username) throw new Error('يمكنك الصرف من عهدتك الشخصية فقط');
    return;
  }
  const cb = findById_('Cashboxes', money.Cashbox_ID);
  if (!cb || allowed.indexOf(String(cb.Warehouse_ID)) < 0) throw new Error('غير مسموح لك بالتعامل على هذه الخزنة');
}

function login_(data) {
  const u = findById_('Users', clean_(data.username), 'Username');
  if (!u || u.Password_Hash !== hash_(clean_(data.password))) {
    return { success: false, error: 'اسم المستخدم أو كلمة المرور غير صحيحة' };
  }
  if (u.Active === 'لا') return { success: false, error: 'هذا الحساب موقوف، تواصل مع مدير الشركة لتفعيله' };
  const role = normRole_(u.Role);
  return { success: true, user: { username: String(u.Username), role, warehouse: role === 'worker' ? clean_(u.Warehouse_ID) : '' }, token: makeToken_(String(u.Username), role) };
}

function addUser_(data) {
  const username = clean_(data.username);
  const password = clean_(data.password);
  if (!username || !password) throw new Error('أدخل اسم المستخدم وكلمة المرور');
  if (findById_('Users', username, 'Username')) throw new Error('اسم المستخدم موجود بالفعل');
  const role = normRole_(data.role);
  appendObj_('Users', { Username: username, Password_Hash: hash_(password), Role: role, Created_At: new Date(), Warehouse_ID: role !== 'worker' ? '' : clean_(data.warehouse), Active: data.active === false ? 'لا' : 'نعم' });
  return { success: true };
}

function updateUser_(data, user) {
  const u = findById_('Users', data.username, 'Username');
  if (!u) throw new Error('المستخدم غير موجود');
  const role = normRole_(data.role);
  if (String(u.Username) === user.username && role !== 'admin') throw new Error('لا يمكنك إلغاء صلاحية المدير عن حسابك الحالي');
  if (String(u.Username) === user.username && data.active === false) throw new Error('لا يمكنك إيقاف حسابك الحالي');
  const obj = { Role: role, Warehouse_ID: role !== 'worker' ? '' : clean_(data.warehouse), Active: data.active === false ? 'لا' : 'نعم' };
  if (clean_(data.password)) obj.Password_Hash = hash_(clean_(data.password));
  updateRow_('Users', u._row, obj);
  return { success: true };
}

function deleteUser_(data, user) {
  if (clean_(data.username) === user.username) throw new Error('لا يمكنك حذف حسابك الحالي');
  const u = findById_('Users', data.username, 'Username');
  if (!u) throw new Error('المستخدم غير موجود');
  audit_(user, 'حذف', 'Users', u.Username, { Username: u.Username, Role: u.Role }, null);
  deleteRow_('Users', u._row);
  return { success: true };
}

function changePassword_(data, user) {
  const u = findById_('Users', user.username, 'Username');
  if (!u || u.Password_Hash !== hash_(clean_(data.oldPassword))) throw new Error('كلمة المرور الحالية غير صحيحة');
  if (clean_(data.newPassword).length < 4) throw new Error('كلمة المرور الجديدة قصيرة (4 أحرف على الأقل)');
  updateRow_('Users', u._row, { Password_Hash: hash_(clean_(data.newPassword)) });
  return { success: true };
}

/* ====================== جلب البيانات ====================== */

function strip_(rows, drop) {
  return rows.map(r => {
    const o = Object.assign({}, r);
    delete o._row;
    (drop || []).forEach(k => delete o[k]);
    return o;
  });
}

function getAllData_(user) {
  const result = { success: true };
  if (user.role === 'admin' || user.role === 'viewer') {
    Object.keys(SHEETS).forEach(name => {
      if (['Users', 'AuditLog', 'Requests'].indexOf(name) >= 0) return;
      result[name] = strip_(readSheet_(name));
    });
    result.Users = readSheet_('Users').map(u => ({ Username: String(u.Username), Role: u.Role, Warehouse_ID: clean_(u.Warehouse_ID), Active: u.Active === 'لا' ? 'لا' : 'نعم' }));
    return result;
  }

  // الموظف: يرى بيانات مخزنه وعملياته فقط، بدون التكاليف والأرصدة
  const allowed = allowedWh_(user);
  const inWh = id => !allowed || allowed.indexOf(String(id)) >= 0;
  const main = mainWarehouseId_();
  const mine = r => String(r.User) === user.username || String(r.Advance_Holder || '') === user.username;
  const cashboxes = readSheet_('Cashboxes').filter(c => !allowed || inWh(c.Warehouse_ID));
  const workers = readSheet_('Workers').filter(w => inWh(w.Warehouse_ID));
  const workerIds = workers.map(w => String(w.ID));

  result.Warehouses = strip_(readSheet_('Warehouses'));
  result.Cashboxes = strip_(cashboxes, ['Opening_Balance']);
  result.Materials = strip_(readSheet_('Materials'), ['Avg_Cost', 'Extract_Price']);
  result.Stock = strip_(readSheet_('Stock'));
  result.Transactions = strip_(readSheet_('Transactions').filter(t => inWh(t.Warehouse_ID || main)), ['Cost_Total']);
  result.Holds = strip_(readSheet_('Holds').filter(t => inWh(t.Warehouse_ID || main)), ['Value']);
  result.StockMoves = strip_(readSheet_('StockMoves').filter(m => inWh(m.From_Warehouse) || inWh(m.To_Warehouse)), ['Cost_Value']);
  result.Payments = strip_(readSheet_('Payments').filter(mine));
  result.Expenses = strip_(readSheet_('Expenses').filter(mine));
  result.Advances = strip_(readSheet_('Advances').filter(a => String(a.User) === user.username || String(a.Holder) === user.username));
  result.CashTransfers = strip_(readSheet_('CashTransfers').filter(mine));
  result.PartyTransfers = strip_(readSheet_('PartyTransfers').filter(mine));
  result.Workers = strip_(workers, ['Rate', 'Opening_Balance']);
  result.WorkerTx = strip_(readSheet_('WorkerTx').filter(mine), ['Gross']);
  result.Attendance = strip_(readSheet_('Attendance').filter(a => workerIds.indexOf(String(a.Worker_ID)) >= 0));
  result.Parties = strip_(readSheet_('Parties'), ['Opening_Balance']);
  result.Prices = [];
  result.Periods = [];
  result.Sorts = strip_(readSheet_('Sorts').filter(r => inWh(r.Warehouse_ID)), ['Value']);
  result.Extracts = strip_(readSheet_('Extracts').filter(r => inWh(r.Warehouse_ID)), ['Price', 'Value', 'Gain']);
  result.Settlements = [];
  result.CashCounts = strip_(readSheet_('CashCounts').filter(c => cashboxes.some(x => String(x.ID) === String(c.Cashbox_ID))), ['Book', 'Actual']);
  result.WriteOffs = [];
  result.Assets = [];
  result.AssetTx = [];
  result.Partners = [];
  result.PartnerTx = [];
  result.Settings = strip_(readSheet_('Settings').filter(s => ['Shop_Name', 'Shop_Phone', 'Shop_Address', 'Shop_Logo', 'Shop_Color', 'Feature_Vehicles', 'Tax_On', 'Tax_Rate', 'Tax_No', 'EInvoice_On', 'Perms'].indexOf(s.Key) >= 0));
  result.Vehicles = strip_(readSheet_('Vehicles').filter(v => v.Active !== 'لا'));
  result.Users = readSheet_('Users').map(u => ({ Username: String(u.Username) }));
  result.Approvals = strip_(readSheet_('Approvals').filter(a => String(a.User) === user.username), ['Data']);
  result.Cheques = strip_(readSheet_('Cheques').filter(c => String(c.User) === user.username));
  result.Taxes = strip_(readSheet_('Taxes').filter(t => String(t.User) === user.username));
  result.limited = true;
  return result;
}

/* ====================== المخازن والخزائن ====================== */

function saveWarehouse_(data) {
  const name = clean_(data.Name);
  if (!name) throw new Error('أدخل اسم المخزن');
  const all = readSheet_('Warehouses');
  const existing = data.ID ? all.find(w => w.ID === data.ID) : null;
  if (all.some(w => clean_(w.Name) === name && (!existing || w.ID !== existing.ID))) throw new Error('يوجد مخزن بنفس الاسم');
  const obj = { Name: name, Location: clean_(data.Location), Notes: clean_(data.Notes) };
  if (existing) {
    updateRow_('Warehouses', existing._row, obj);
    return { success: true, id: existing.ID };
  }
  obj.ID = newId_('WH');
  obj.Created_At = new Date();
  if (data.createCashbox !== false) {
    const cbId = newId_('CB');
    appendObj_('Cashboxes', { ID: cbId, Name: 'خزنة ' + name, Warehouse_ID: obj.ID, Is_General: '', Opening_Balance: num_(data.Opening_Balance), Notes: '', Created_At: new Date() });
    obj.Cashbox_ID = cbId;
  }
  appendObj_('Warehouses', obj);
  return { success: true, id: obj.ID };
}

function deleteWarehouse_(data, user) {
  const id = String(data.id);
  if (readSheet_('Warehouses').length <= 1) throw new Error('لا يمكن حذف آخر مخزن');
  if (readSheet_('Stock').some(s => String(s.Warehouse_ID) === id && Math.abs(num_(s.Qty)) > 0.0001)) throw new Error('المخزن به أرصدة، انقلها أولاً');
  const used = readSheet_('Transactions').some(t => String(t.Warehouse_ID) === id) ||
               readSheet_('Holds').some(t => String(t.Warehouse_ID) === id) ||
               readSheet_('StockMoves').some(m => String(m.From_Warehouse) === id || String(m.To_Warehouse) === id) ||
               readSheet_('Workers').some(w => String(w.Warehouse_ID) === id) ||
               readSheet_('Users').some(u => String(u.Warehouse_ID) === id);
  if (used) throw new Error('لا يمكن حذف مخزن له حركات أو عمال أو مستخدمين مرتبطين به');
  readSheet_('Cashboxes').filter(c => String(c.Warehouse_ID) === id).forEach(c => updateRow_('Cashboxes', c._row, { Warehouse_ID: '' }));
  return deleteById_('Warehouses', id, user);
}

function saveCashbox_(data) {
  const name = clean_(data.Name);
  if (!name) throw new Error('أدخل اسم الخزنة');
  const all = readSheet_('Cashboxes');
  const existing = data.ID ? all.find(c => c.ID === data.ID) : null;
  if (all.some(c => clean_(c.Name) === name && (!existing || c.ID !== existing.ID))) throw new Error('توجد خزنة بنفس الاسم');
  const obj = { Name: name, Warehouse_ID: clean_(data.Warehouse_ID), Opening_Balance: num_(data.Opening_Balance), Notes: clean_(data.Notes) };
  if (existing) {
    if (existing.Is_General === 'نعم') obj.Warehouse_ID = '';
    updateRow_('Cashboxes', existing._row, obj);
    return { success: true, id: existing.ID };
  }
  obj.ID = newId_('CB');
  obj.Is_General = '';
  obj.Created_At = new Date();
  appendObj_('Cashboxes', obj);
  return { success: true, id: obj.ID };
}

function deleteCashbox_(data, user) {
  const id = String(data.id);
  const cb = findById_('Cashboxes', id);
  if (!cb) throw new Error('الخزنة غير موجودة');
  if (cb.Is_General === 'نعم') throw new Error('لا يمكن حذف الخزنة العامة');
  const used = ['Transactions', 'Payments', 'Expenses', 'Advances', 'WorkerTx', 'PartnerTx'].some(n => readSheet_(n).some(r => String(r.Cashbox_ID) === id)) ||
               readSheet_('CashTransfers').some(r => String(r.From_Cashbox) === id || String(r.To_Cashbox) === id);
  if (used) throw new Error('لا يمكن حذف خزنة لها حركات مسجلة');
  readSheet_('Warehouses').filter(w => String(w.Cashbox_ID) === id).forEach(w => updateRow_('Warehouses', w._row, { Cashbox_ID: '' }));
  return deleteById_('Cashboxes', id, user);
}

function resolveWarehouse_(id) {
  id = clean_(id) || mainWarehouseId_();
  const wh = findById_('Warehouses', id);
  if (!wh) throw new Error('المخزن غير موجود');
  return wh;
}

function resolveMoney_(data, wh, allowAdvance, allowPartner) {
  const partnerId = allowPartner ? clean_(data.Partner_ID) : '';
  if (partnerId) {
    const p = findById_('Partners', partnerId);
    if (!p || p.Kind !== 'شريك') throw new Error('الشريك غير موجود');
    return { Cashbox_ID: '', Advance_Holder: '', Partner_ID: p.ID };
  }
  const holder = allowAdvance ? clean_(data.Advance_Holder) : '';
  if (holder) return { Cashbox_ID: '', Advance_Holder: holder, Partner_ID: '' };
  const cbId = clean_(data.Cashbox_ID) || (wh && wh.Cashbox_ID) || generalCashboxId_();
  if (!findById_('Cashboxes', cbId)) throw new Error('الخزنة غير موجودة');
  return { Cashbox_ID: cbId, Advance_Holder: '', Partner_ID: '' };
}

/* ====================== أرصدة المخزون ====================== */

function stockQty_(materialId, warehouseId) {
  const row = readSheet_('Stock').find(s => String(s.Material_ID) === String(materialId) && String(s.Warehouse_ID) === String(warehouseId));
  return row ? num_(row.Qty) : 0;
}

/** تكلفة الوحدة: المتوسط، ولو الصنف ليه رصيد ومتوسطه اتحسب صفر يفضل صفر (بضاعة من غير تكلفة)، غير كده سعر الشراء */
function matCost_(mat) {
  const a = num_(mat.Avg_Cost);
  if (a) return a;
  return num_(mat.Stock) > 0.0001 && mat.Avg_Cost !== '' && mat.Avg_Cost !== null && mat.Avg_Cost !== undefined ? 0 : num_(mat.Buy_Price);
}
function adjustStock_(materialId, warehouseId, delta) {
  if (!delta) return;
  const row = readSheet_('Stock').find(s => String(s.Material_ID) === String(materialId) && String(s.Warehouse_ID) === String(warehouseId));
  const tk = materialId + '|' + warehouseId;
  if (!(tk in STOCK_TOUCH_)) STOCK_TOUCH_[tk] = row ? num_(row.Qty) : 0;
  if (row) updateRow_('Stock', row._row, { Qty: round_(num_(row.Qty) + delta) });
  else appendObj_('Stock', { Material_ID: materialId, Warehouse_ID: warehouseId, Qty: round_(delta) });
  const mat = findById_('Materials', materialId);
  if (mat) updateRow_('Materials', mat._row, { Stock: round_(num_(mat.Stock) + delta) });
}

/* ====================== الأصناف والعبوات والأسعار ====================== */

function packages_(mat) {
  try {
    const list = JSON.parse(mat.Packages || '[]');
    return Array.isArray(list) ? list : [];
  } catch (e) { return []; }
}

function packFactor_(mat, data) {
  const name = clean_(data.Pack_Name);
  if (!name) return 1;
  let f = num_(data.Pack_Factor);
  if (!(f > 0)) {
    const p = packages_(mat).find(x => clean_(x.Name) === name);
    f = p ? num_(p.Factor) : 0;
  }
  if (!(f > 0)) throw new Error('العبوة "' + name + '" غير معرّفة للصنف ' + mat.Name);
  return f;
}

function logPrice_(materialId, buy, sell, user) {
  appendObj_('Prices', { ID: newId_('PR'), Date: new Date(), Material_ID: materialId, Buy_Price: num_(buy), Sell_Price: num_(sell), User: user.username });
}

/* نوع الوحدة: «كجم170» و«كيلو» و«كجم» كلهم كجم */
function unitKind_(u) {
  const s = clean_(u).toLowerCase();
  if (!s || /كجم|كيلو|كغ|kg/.test(s)) return 'كجم';
  if (/طن|ton/.test(s)) return 'طن';
  if (/قطع|عدد|حبة|pcs/.test(s)) return 'قطعة';
  return s.replace(/[0-9٠-٩.,،]/g, '').trim();
}
function materialUsed_(id) {
  id = String(id);
  if (readSheet_('Stock').some(r => String(r.Material_ID) === id && Math.abs(num_(r.Qty)) > 0.0001)) return true;
  return ['Transactions', 'Holds', 'StockMoves', 'Extracts'].some(sh => readSheet_(sh).some(r => String(r.Material_ID) === id));
}

function saveMaterial_(data, user) {
  const name = clean_(data.Name);
  if (!name) throw new Error('أدخل اسم الصنف');
  const existing = data.ID ? findById_('Materials', data.ID) : null;
  if (readSheet_('Materials').some(m => clean_(m.Name) === name && (!existing || m.ID !== existing.ID))) throw new Error('يوجد صنف بنفس الاسم');
  const unit = clean_(data.Unit) || 'كجم';
  if (/[0-9٠-٩]/.test(unit)) throw new Error('الوحدة كلمة بس (كجم، طن، قطعة) — لو فيه وزن عبوة ضيفه في العبوات');
  if (existing && !data.Unit_OK && unitKind_(existing.Unit) !== unitKind_(unit) && materialUsed_(existing.ID)) {
    throw new Error('الصنف ليه رصيد وحركات متسجلة بالـ' + (clean_(existing.Unit) || 'كجم') + ' — تغيير الوحدة مش بيحوّل الكميات');
  }

  const packs = (Array.isArray(data.Packages) ? data.Packages : []).filter(p => clean_(p.Name)).map(p => {
    if (!(num_(p.Factor) > 0)) throw new Error('أدخل عدد الوحدات داخل العبوة "' + clean_(p.Name) + '"');
    return { Name: clean_(p.Name), Factor: num_(p.Factor), Sell_Price: num_(p.Sell_Price), Buy_Price: num_(p.Buy_Price) };
  });
  const names = packs.map(p => p.Name);
  if (names.some((n, i) => names.indexOf(n) !== i)) throw new Error('يوجد عبوتان بنفس الاسم');

  const obj = {
    Name: name,
    Unit: unit,
    Buy_Price: num_(data.Buy_Price),
    Sell_Price: num_(data.Sell_Price),
    Min_Stock: num_(data.Min_Stock),
    Notes: clean_(data.Notes),
    Category: clean_(data.Category),
    Packages: packs.length ? JSON.stringify(packs) : '',
    For_Sorting: data.For_Sorting === true || data.For_Sorting === 'نعم' ? 'نعم' : '',
    Extract_Price: num_(data.Extract_Price)
  };
  if (obj.Extract_Price < 0) throw new Error('سعر الاستخلاص غير صالح');
  if (obj.For_Sorting) obj.Extract_Price = 0;
  if (existing && existing.For_Sorting === 'نعم' && !obj.For_Sorting && pendingExtracts_(existing.ID).length) throw new Error('الخلطة عليها استخلاص لم يُصفَّ بعد، اعمل تصفية الأول');
  if (existing && obj.For_Sorting && existing.For_Sorting !== 'نعم' && readSheet_('Extracts').some(r => String(r.Material_ID) === existing.ID)) throw new Error('الصنف اتسجل كناتج استخلاص قبل كده، لا يمكن جعله خلطة للفرز');
  if (existing) {
    if (num_(existing.Buy_Price) !== obj.Buy_Price || num_(existing.Sell_Price) !== obj.Sell_Price) logPrice_(existing.ID, obj.Buy_Price, obj.Sell_Price, user);
    updateRow_('Materials', existing._row, obj);
    return { success: true, id: existing.ID };
  }
  obj.ID = newId_('M');
  obj.Stock = 0;
  obj.Avg_Cost = num_(data.Buy_Price);
  obj.Created_At = new Date();
  appendObj_('Materials', obj);
  logPrice_(obj.ID, obj.Buy_Price, obj.Sell_Price, user);
  const opening = num_(data.Stock);
  if (opening) {
    adjustStock_(obj.ID, resolveWarehouse_(data.Warehouse_ID).ID, opening);
    // رصيد أول المدة من البضاعة: جزء من رأس المال الافتتاحي (لمراجعة حركة رأس المال)
    saveSetting_('Opening_Stock_Value', round_(num_(settingValue_('Opening_Stock_Value')) + opening * obj.Avg_Cost, 2));
  }
  return { success: true, id: obj.ID };
}

/** لوحة أسعار اليوم: تحديث أسعار عدة أصناف مرة واحدة مع حفظ السجل */
function savePrices_(data, user) {
  const items = Array.isArray(data.items) ? data.items : [];
  let changed = 0;
  items.forEach(it => {
    const mat = findById_('Materials', it.Material_ID);
    if (!mat) return;
    const buy = num_(it.Buy_Price), sell = num_(it.Sell_Price);
    if (buy < 0 || sell < 0) throw new Error('سعر غير صالح للصنف ' + mat.Name);
    const oldBuy = num_(mat.Buy_Price), oldSell = num_(mat.Sell_Price);
    const hasEx = it.Extract_Price !== undefined && it.Extract_Price !== null && it.Extract_Price !== '' && mat.For_Sorting !== 'نعم';
    const ex = hasEx ? num_(it.Extract_Price) : num_(mat.Extract_Price);
    if (ex < 0) throw new Error('سعر استخلاص غير صالح للصنف ' + mat.Name);
    if (ex !== num_(mat.Extract_Price)) { updateRow_('Materials', mat._row, { Extract_Price: ex }); if (buy === oldBuy && sell === oldSell) { changed++; return; } }
    if (buy === oldBuy && sell === oldSell) return;
    const upd = { Buy_Price: buy, Sell_Price: sell };
    if (it.scalePacks) {
      const packs = packages_(mat).map(p => ({
        Name: p.Name, Factor: p.Factor,
        Sell_Price: oldSell > 0 ? round_(num_(p.Sell_Price) * sell / oldSell, 2) : round_(sell * num_(p.Factor), 2),
        Buy_Price: num_(p.Buy_Price) ? (oldBuy > 0 ? round_(num_(p.Buy_Price) * buy / oldBuy, 2) : round_(buy * num_(p.Factor), 2)) : 0
      }));
      if (packs.length) upd.Packages = JSON.stringify(packs);
    }
    updateRow_('Materials', mat._row, upd);
    logPrice_(mat.ID, buy, sell, user);
    changed++;
  });
  return { success: true, changed: changed };
}

function deleteMaterial_(data, user) {
  const id = String(data.id);
  if (['Transactions', 'Holds', 'StockMoves', 'Sorts', 'PartnerTx', 'Extracts'].some(n => readSheet_(n).some(t => String(t.Material_ID) === id)) ||
      ['Extracts', 'Settlements'].some(n => readSheet_(n).some(t => String(t.Source_ID) === id))) {
    throw new Error('لا يمكن حذف صنف له حركات مسجلة');
  }
  readSheet_('Stock').filter(s => String(s.Material_ID) === id).reverse().forEach(s => deleteRow_('Stock', s._row));
  return deleteById_('Materials', id, user);
}

/* ====================== الفواتير (بيع / شراء متعددة الأصناف) ====================== */

/** يحوّل طلب صنف واحد (الصيغة القديمة) إلى فاتورة بسطر واحد */
function singleLine_(d) {
  return {
    ID: d.ID, Type: d.Type, Party: d.Party, Warehouse_ID: d.Warehouse_ID, Date: d.Date, Paid: d.Paid, Notes: d.Notes,
    Cashbox_ID: d.Cashbox_ID, Advance_Holder: d.Advance_Holder, Partner_ID: d.Partner_ID, Truck_No: d.Truck_No, Driver: d.Driver, Photos: d.Photos,
    lines: [{ Material_ID: d.Material_ID, Gross: d.Gross, Tare: d.Tare, Qty: d.Qty, Pack_Name: d.Pack_Name, Pack_Factor: d.Pack_Factor, Pack_Qty: d.Pack_Qty, Unit_Price: d.Unit_Price }]
  };
}

function invoiceLines_(invId) {
  return readSheet_('Transactions').filter(t => String(t.Invoice_ID || t.ID) === String(invId));
}

function invoiceInput_(lines) {
  const h = lines[0];
  return {
    Type: h.Type, Party: h.Party, Warehouse_ID: h.Warehouse_ID, Date: h.Date, Notes: h.Notes,
    Paid: round_(lines.reduce((s, l) => s + num_(l.Paid), 0), 2),
    Cashbox_ID: h.Cashbox_ID, Advance_Holder: h.Advance_Holder, Partner_ID: h.Partner_ID, Truck_No: h.Truck_No, Driver: h.Driver, Photos: h.Photos, Vehicle_ID: h.Vehicle_ID, Tax_Rate: taxOf_(h.Invoice_ID || h.ID),
    Transport: transportOf_(h.Invoice_ID || h.ID),
    // الشراء: الكمية المتسجلة صافية بعد خصم الوزن، فالمدخل الأصلي = الكمية + الخصم
    lines: lines.map(l => ({ Material_ID: l.Material_ID, Gross: l.Gross, Tare: l.Tare, Qty: l.Type === 'شراء' && !num_(l.Gross) && !clean_(l.Pack_Name) ? round_(num_(l.Qty) + num_(l.Disc_Qty)) : l.Qty, Pack_Name: l.Pack_Name, Pack_Factor: l.Pack_Factor, Pack_Qty: l.Pack_Qty, Unit_Price: l.Unit_Price, Disc_Qty: l.Disc_Qty, Disc_Amount: l.Disc_Amount }))
  };
}

function saveInvoice_(data, user) {
  if (!data.ID) return createInvoice_(data, user, {});
  const old = invoiceLines_(data.ID);
  if (!old.length) throw new Error('الفاتورة غير موجودة (ربما تم إقفال فترتها)');
  if (clean_(old[0].Return_Of)) throw new Error('المرتجع مابيتعدّلش — احذفه وسجّله من تاني');
  noReturns_(data.ID);
  const oldInput = invoiceInput_(old);
  removeTransport_(data.ID);
  removeTax_(data.ID);
  removeInvoiceLines_(old);
  try {
    const res = createInvoice_(data, user, { id: data.ID, user: old[0].User, editedBy: user.username });
    audit_(user, 'تعديل', 'Transactions', data.ID, old, invoiceLines_(data.ID));
    return res;
  } catch (e) {
    oldInput.Zero_OK = true;
    createInvoice_(oldInput, { username: old[0].User, role: 'admin' }, { id: data.ID, user: old[0].User, editedBy: old[0].Edited_By, editedAt: old[0].Edited_At });
    throw e;
  }
}

/** حساب وفحص سطور الفاتورة قبل أي كتابة. hold: تحت المعاينة، فالسعر ممكن يكون لسه فاضي */
function invoiceCalc_(data, user, hold) {
  const type = data.Type === 'بيع' ? 'بيع' : 'شراء';
  const wh = resolveWarehouse_(data.Warehouse_ID);
  checkWh_(user, wh.ID);
  const rawLines = Array.isArray(data.lines) ? data.lines : [];
  if (!rawLines.length) throw new Error('أضف صنفاً واحداً على الأقل');

  const lines = rawLines.map((l, i) => {
    const mat = findById_('Materials', l.Material_ID);
    if (!mat) throw new Error('اختر الصنف في السطر ' + (i + 1));
    const packName = clean_(l.Pack_Name);
    const factor = packFactor_(mat, l);
    const gross = packName ? 0 : num_(l.Gross);
    const tare = packName ? 0 : num_(l.Tare);
    const units = packName ? num_(l.Pack_Qty) : (gross > 0 ? gross - tare : num_(l.Qty));
    const full = round_(units * factor);
    if (full <= 0) throw new Error('الكمية في السطر ' + (i + 1) + ' (' + mat.Name + ') يجب أن تكون أكبر من صفر');
    const price = num_(l.Unit_Price);
    if (price < 0) throw new Error('السعر غير صالح في السطر ' + (i + 1));
    // الخصم: وزن (بوحدة الصنف) ومبلغ ثابت على السطر. الشراء بيدخل المخزن الصافي، والبيع بيطلع الوزن الكامل
    const dq = round_(num_(l.Disc_Qty)), da = round_(num_(l.Disc_Amount), 2);
    if (dq < 0 || da < 0) throw new Error('الخصم غير صالح في السطر ' + (i + 1));
    if (dq >= full - 0.0001 && dq > 0) throw new Error('خصم الوزن أكبر من الكمية في السطر ' + (i + 1) + ' (' + mat.Name + ')');
    const lineTotal = round_((units - dq / factor) * price - da, 2);
    if (lineTotal < -0.001) throw new Error('خصم المبلغ أكبر من قيمة السطر ' + (i + 1) + ' (' + mat.Name + ')');
    const qty = type === 'شراء' ? round_(full - dq) : full;
    // بيع بسعر صفر لازم يكون مقصود (الواجهة بتطلب تأكيد)
    if (type === 'بيع' && price === 0 && !data.Zero_OK && !hold) throw new Error('سعر البيع صفر في السطر ' + (i + 1) + ' (' + mat.Name + ') — اكتب السعر أو أكّد إن ده مقصود');
    return { mat: mat, packName: packName, factor: factor, gross: gross, tare: tare, units: units, qty: qty, price: price, total: Math.max(lineTotal, 0), dq: dq, da: da };
  });
  if (type === 'بيع') {
    const need = {};
    lines.forEach(l => { need[l.mat.ID] = (need[l.mat.ID] || 0) + l.qty; });
    Object.keys(need).forEach(id => {
      const available = stockQty_(id, wh.ID);
      if (need[id] > available + 0.0001) {
        const m = findById_('Materials', id);
        throw new Error('المتاح من ' + m.Name + ' في ' + wh.Name + ' هو ' + available + ' ' + m.Unit + ' فقط');
      }
    });
  }
  return { type: type, wh: wh, lines: lines };
}

function createInvoice_(data, user, opts) {
  const calc = invoiceCalc_(data, user), type = calc.type, wh = calc.wh, lines = calc.lines;
  const total = round_(lines.reduce((s, l) => s + l.total, 0), 2);
  const paid = data.Paid === '' || data.Paid === undefined || data.Paid === null ? total : round_(num_(data.Paid), 2);
  if (paid < 0) throw new Error('المدفوع غير صالح');
  if (paid > total + 0.001) throw new Error('المدفوع أكبر من إجمالي الفاتورة');
  const money = resolveMoney_(data, wh, type === 'شراء', true);
  checkMoney_(user, money);
  const party = clean_(data.Party) || (type === 'شراء' ? 'مورد نقدي' : 'عميل نقدي');
  const tr = transportInput_(data.Transport, lines.reduce((s, l) => s + l.qty, 0), wh, user, type === 'شراء');
  ensureParty_(party, type === 'شراء' ? 'مورد' : 'عميل');
  // مصاريف نقل الشراء على تكلفة البضاعة: تُوزّع على السطور بنسبة قيمتها (أو كميتها لو بدون قيمة)
  let trLeft = tr && tr.inCost ? tr.amount : 0;
  const trBase = total > 0 ? total : lines.reduce((s, l) => s + l.qty, 0);
  lines.forEach((l, i) => {
    l.extra = !trLeft ? 0 : i === lines.length - 1 ? round_(trLeft, 2) : round_(tr.amount * (total > 0 ? l.total : l.qty) / trBase, 2);
    trLeft -= l.extra;
  });

  // توزيع المدفوع على السطور بنسبة قيمتها
  let left = paid;
  lines.forEach((l, i) => {
    l.paid = i === lines.length - 1 ? round_(left, 2) : (total > 0 ? round_(paid * l.total / total, 2) : 0);
    left -= l.paid;
  });

  const invId = opts.id || newId_(type === 'شراء' ? 'P' : 'S');
  const date = dateOf_(data.Date);
  const created = [];
  try {
    lines.forEach((l, i) => {
      const mat = findById_('Materials', l.mat.ID);
      const avg = matCost_(mat);
      let costTotal;
      if (type === 'شراء') {
        const base = Math.max(num_(mat.Stock), 0);
        costTotal = round_(l.total + l.extra, 2);
        updateRow_('Materials', mat._row, { Avg_Cost: round_((base * avg + costTotal) / (base + l.qty), 6), Buy_Price: round_(l.price / l.factor, 4) });
        adjustStock_(mat.ID, wh.ID, l.qty);
      } else {
        costTotal = round_(l.qty * avg, 2);
        adjustStock_(mat.ID, wh.ID, -l.qty);
      }
      const obj = {
        ID: invId + '-' + (i + 1), Invoice_ID: invId, Date: date, Type: type, Party: party,
        Material_ID: mat.ID, Material_Name: mat.Name, Gross: l.gross || '', Tare: l.gross ? l.tare : '',
        Qty: l.qty, Unit_Price: l.price, Total: l.total, Paid: l.paid, Cost_Total: costTotal, Notes: clean_(data.Notes),
        User: opts.user || user.username, Warehouse_ID: wh.ID, Cashbox_ID: money.Cashbox_ID, Advance_Holder: money.Advance_Holder, Partner_ID: money.Partner_ID,
        Pack_Name: l.packName, Pack_Factor: l.packName ? l.factor : '', Pack_Qty: l.packName ? l.units : '',
        Truck_No: clean_(data.Truck_No), Driver: clean_(data.Driver), Photos: clean_(data.Photos),
        Disc_Qty: l.dq || '', Disc_Amount: l.da || '', Vehicle_ID: clean_(data.Vehicle_ID)
      };
      if (opts.editedBy) { obj.Edited_By = opts.editedBy; obj.Edited_At = opts.editedAt || new Date(); }
      appendObj_('Transactions', obj);
      created.push(obj);
    });
    if (tr) addTransport_(tr, invId, date, 'نقل فاتورة ' + type + ' - ' + party, opts, user);
    addTax_(data, invId, date, type, party, total, paid, money, opts, user);
  } catch (e) {
    removeTransport_(invId);
    removeTax_(invId);
    removeInvoiceLines_(created.map(c => findById_('Transactions', c.ID)).filter(Boolean));
    throw e;
  }
  return { success: true, id: invId, total: total };
}

function removeTransactionLine_(t) {
  const whId = clean_(t.Warehouse_ID) || mainWarehouseId_();
  const mat = findById_('Materials', t.Material_ID);
  const qty = num_(t.Qty);
  if (mat) {
    if (t.Type === 'شراء') {
      const stock = num_(mat.Stock);
      const remaining = stock - qty;
      if (remaining > 0) {
        const value = stock * num_(mat.Avg_Cost) - (t.Cost_Total === '' || t.Cost_Total === undefined ? num_(t.Total) : num_(t.Cost_Total));
        updateRow_('Materials', mat._row, { Avg_Cost: round_(Math.max(value, 0) / remaining, 6) });
      }
      adjustStock_(mat.ID, whId, -qty);
    } else {
      // حذف مرتجع بيع: البضاعة بتخرج بنفس القيمة اللي رجعت بيها
      const left = num_(mat.Stock) + qty;
      if (qty < 0 && left > 0.0001) updateRow_('Materials', mat._row, { Avg_Cost: round_(Math.max(num_(mat.Stock) * matCost_(mat) + num_(t.Cost_Total), 0) / left, 6) });
      adjustStock_(mat.ID, whId, qty);
    }
  }
  deleteRow_('Transactions', findById_('Transactions', t.ID)._row);
}

function removeInvoiceLines_(lines) {
  lines.slice().reverse().forEach(l => removeTransactionLine_(l));
}

function deleteInvoice_(id, user) {
  let lines = invoiceLines_(id);
  if (!lines.length) {
    const t = findById_('Transactions', id);
    if (t) lines = invoiceLines_(t.Invoice_ID || t.ID);
  }
  if (!lines.length) throw new Error('الفاتورة غير موجودة');
  noReturns_(lines[0].Invoice_ID || lines[0].ID);
  audit_(user, 'حذف', 'Transactions', lines[0].Invoice_ID || lines[0].ID, lines, null);
  removeTransport_(lines[0].Invoice_ID || lines[0].ID);
  removeTax_(lines[0].Invoice_ID || lines[0].ID);
  removeInvoiceLines_(lines);
  return { success: true };
}

/* ====================== المرتجعات ======================
 * المرتجع سطور في الفواتير بالسالب (كمية وقيمة ومدفوع وتكلفة)، فبيتخصم لوحده من الحساب والمبيعات والأرباح.
 * مرتجع البيع بيدخل بنفس التكلفة اللي خرج بيها ، ومرتجع الشراء بيخرج بتكلفة شرائه (retOutCost_) والفرق عن قيمته في فروق الهالك */
function returnsOf_(invId) { return readSheet_('Transactions').filter(t => String(t.Return_Of) === String(invId)); }
function noReturns_(invId) { if (returnsOf_(invId).length) throw new Error('الفاتورة دي عليها مرتجع — احذف المرتجع الأول'); }
/** قيمة خروج بضاعة راجعة للمورد (base = تكلفة شرائها). لو البضاعة اتخلطت واتباع أغلبها والمتوسط هيتشوّه: بمتوسط التكلفة */
function retOutCost_(stock, avg, q, base) {
  const s = Math.max(stock, 0), rem = s - q;
  if (rem <= 0.0001) return { v: q * avg, avg: avg };
  const next = (s * avg - base) / rem;
  return Math.abs(next - avg) <= avg * 0.2 ? { v: base, avg: round_(next, 6) } : { v: q * avg, avg: avg };
}
/** { Return_Of, Date, Paid, lines: [{ Line, Qty (بوحدة الصنف), Total }], Notes } */
function saveReturn_(data, user) {
  if (data.ID) throw new Error('المرتجع مابيتعدّلش — احذفه وسجّله من تاني');
  const orig = invoiceLines_(data.Return_Of).map(l => Object.assign({}, l));
  if (!orig.length) throw new Error('الفاتورة الأصلية غير موجودة (ربما تم إقفال فترتها)');
  const o = orig[0], buy = o.Type === 'شراء', origId = clean_(o.Invoice_ID) || o.ID;
  if (clean_(o.Return_Of)) throw new Error('ده مرتجع أصلاً');
  const wh = resolveWarehouse_(o.Warehouse_ID), date = dateOf_(data.Date), before = returnsOf_(origId);
  checkWh_(user, wh.ID);
  if (dayKey_(date) < dayKey_(o.Date)) throw new Error('تاريخ المرتجع قبل تاريخ الفاتورة');
  const seen = {};
  const lines = (Array.isArray(data.lines) ? data.lines : []).filter(l => num_(l && l.Qty) !== 0).map(l => {
    const src = orig.find(x => String(x.ID) === String(l.Line)), q = round_(num_(l.Qty));
    if (!src || seen[l.Line]) throw new Error('سطر المرتجع مش من الفاتورة دي');
    seen[l.Line] = true;
    const mat = findById_('Materials', src.Material_ID);
    if (!mat) throw new Error('الصنف ' + src.Material_Name + ' غير موجود');
    const past = before.filter(b => String(b.Return_Line) === String(src.ID)), left = round_(num_(src.Qty) + past.reduce((s, b) => s + num_(b.Qty), 0));
    if (q < 0 || q > left + 0.0001) throw new Error('أقصى كمية ترجع من ' + src.Material_Name + ' هي ' + left + ' ' + mat.Unit);
    // آخر جزء بياخد باقي القيمة بالظبط
    const worth = q >= left - 0.0001 ? round_(num_(src.Total) + past.reduce((s, b) => s + num_(b.Total), 0), 2) : round_(num_(src.Total) * q / num_(src.Qty), 2);
    const max = round_(num_(src.Total) * q / num_(src.Qty), 2);
    const total = l.Total === '' || l.Total === undefined || l.Total === null ? Math.max(Math.min(worth, max + 0.05), 0) : round_(num_(l.Total), 2);
    if (total < 0 || total > max + 0.05) throw new Error('قيمة مرتجع ' + src.Material_Name + ' أكبر من قيمتها في الفاتورة');
    return { src: src, matId: mat.ID, q: q, total: total, cost: num_(src.Cost_Total) * q / num_(src.Qty) };
  });
  if (!lines.length) throw new Error('اكتب الكمية اللي رجعت');
  if (buy) {
    const need = {};
    lines.forEach(l => { need[l.matId] = (need[l.matId] || 0) + l.q; });
    Object.keys(need).forEach(id => { const a = stockQty_(id, wh.ID); if (need[id] > a + 0.0001) { const m = findById_('Materials', id); throw new Error('المتاح من ' + m.Name + ' في ' + wh.Name + ' هو ' + a + ' ' + m.Unit + ' فقط'); } });
  }
  const total = round_(lines.reduce((s, l) => s + l.total, 0), 2), named = o.Party !== 'مورد نقدي' && o.Party !== 'عميل نقدي';
  const paid = data.Paid === '' || data.Paid === undefined || data.Paid === null ? (named ? 0 : total) : round_(num_(data.Paid), 2);
  if (paid < 0 || paid > total + 0.001) throw new Error('المبلغ المرتجع أكبر من قيمة المرتجع');
  if (!named && Math.abs(paid - total) > 0.001) throw new Error('الفاتورة نقدي من غير اسم، فلازم المبلغ كله يترد');
  const money = resolveMoney_(data, wh, !buy, true);
  checkMoney_(user, money);
  const id = newId_(buy ? 'PR' : 'SR');
  let left = paid;
  lines.forEach((l, i) => {
    const mat = findById_('Materials', l.matId), src = l.src, f = clean_(src.Pack_Name) ? num_(src.Pack_Factor) || 1 : 1, stock = num_(mat.Stock), avg = matCost_(mat);
    const pay = i === lines.length - 1 ? round_(left, 2) : (total > 0 ? round_(paid * l.total / total, 2) : 0);
    left -= pay;
    let cost = l.cost, next;
    if (buy) { const r = retOutCost_(stock, avg, l.q, l.cost); cost = r.v; next = r.avg; } else next = (Math.max(stock, 0) * avg + cost) / (Math.max(stock, 0) + l.q);
    updateRow_('Materials', mat._row, { Avg_Cost: round_(next, 6) });
    adjustStock_(mat.ID, wh.ID, buy ? -l.q : l.q);
    appendObj_('Transactions', {
      ID: id + '-' + (i + 1), Invoice_ID: id, Return_Of: origId, Return_Line: src.ID, Date: date, Type: o.Type, Party: o.Party, Material_ID: mat.ID, Material_Name: mat.Name, Qty: -l.q,
      Unit_Price: round_(l.total / (l.q / f), 6), Total: -l.total, Paid: -pay, Cost_Total: -round_(cost, 2), Notes: clean_(data.Notes), User: user.username, Warehouse_ID: wh.ID,
      Cashbox_ID: money.Cashbox_ID, Advance_Holder: money.Advance_Holder, Partner_ID: money.Partner_ID, Pack_Name: src.Pack_Name, Pack_Factor: src.Pack_Factor, Pack_Qty: clean_(src.Pack_Name) ? -round_(l.q / f) : '',
      Truck_No: clean_(data.Truck_No), Driver: clean_(data.Driver)
    });
  });
  const tax = readSheet_('Taxes').find(x => String(x.Ref_ID) === String(origId));
  if (tax && total > 0) {
    const amount = round_(total * num_(tax.Rate) / 100, 2), full = paid >= total - 0.001 && !money.Advance_Holder && !money.Partner_ID;
    if (amount > 0) appendObj_('Taxes', { ID: 'TAX-' + id, Date: date, Ref_ID: id, Kind: tax.Kind, Party: o.Party, Base: -total, Rate: tax.Rate, Amount: -amount, Paid: full ? -amount : 0, Cashbox_ID: full ? money.Cashbox_ID : '', User: user.username });
  }
  audit_(user, 'مرتجع', 'Transactions', id, null, invoiceLines_(id));
  return { success: true, id: id, total: total };
}

/* ====================== فواتير تحت المعاينة ======================
 * البضاعة بتتحرك من المخزن على طول، والفاتورة مش بتدخل حساب العميل/المورد ولا الأرباح لحد القرار:
 * اعتماد = فاتورة عادية بالسعر والكمية النهائيين ، رجوع = البضاعة بترجع مكانها. القيمة لحد القرار في حساب وسيط بالميزان */
function holdLines_(id) { return readSheet_('Holds').filter(h => String(h.Hold_ID) === String(id)); }
function holdMats_(id) { return holdLines_(id).map(h => h.Material_ID); }
function openHold_(id) {
  const lines = holdLines_(id);
  if (!lines.length) throw new Error('الفاتورة تحت المعاينة غير موجودة');
  if (lines[0].Status !== 'معلق') throw new Error('الفاتورة دي اتقرر فيها قبل كده (' + lines[0].Status + ')');
  return lines;
}
/** dir = 1 تطبيق أثر السطر على المخزون ، -1 إلغاؤه */
function applyHold_(h, dir) {
  const mat = findById_('Materials', h.Material_ID), qty = num_(h.Qty), buy = h.Type === 'شراء';
  if (!mat) return;
  if (buy) {
    const stock = num_(mat.Stock), left = stock + dir * qty;
    if (left > 0.0001) updateRow_('Materials', mat._row, { Avg_Cost: round_(Math.max(Math.max(stock, 0) * matCost_(mat) + dir * num_(h.Value), 0) / (dir > 0 ? Math.max(stock, 0) + qty : left), 6) });
  }
  // رجوع بضاعة كانت عند العميل: بترجع بنفس القيمة اللي خرجت بيها
  if (!buy && dir < 0) { const stock = Math.max(num_(mat.Stock), 0); updateRow_('Materials', mat._row, { Avg_Cost: round_((stock * matCost_(mat) + num_(h.Value)) / (stock + qty), 6) }); }
  adjustStock_(mat.ID, clean_(h.Warehouse_ID), (buy ? dir : -dir) * qty);
}
function createHold_(data, user, opts) {
  const calc = invoiceCalc_(data, user, true), type = calc.type;
  const party = clean_(data.Party);
  if (!party) throw new Error('اكتب اسم ' + (type === 'شراء' ? 'المورد' : 'العميل') + ' — الفاتورة تحت المعاينة لازم تبقى باسم حد');
  ensureParty_(party, type === 'شراء' ? 'مورد' : 'عميل');
  const id = opts.id || newId_('H'), date = dateOf_(data.Date);
  calc.lines.forEach((l, i) => {
    const mat = findById_('Materials', l.mat.ID);
    const row = {
      ID: id + '-' + (i + 1), Hold_ID: id, Date: date, Type: type, Party: party, Material_ID: mat.ID, Material_Name: mat.Name, Gross: l.gross || '', Tare: l.gross ? l.tare : '',
      Qty: l.qty, Unit_Price: l.price || '', Total: l.total, Value: type === 'شراء' && l.price > 0 ? l.total : round_(l.qty * matCost_(mat), 2), Notes: clean_(data.Notes), User: opts.user || user.username,
      Warehouse_ID: calc.wh.ID, Pack_Name: l.packName, Pack_Factor: l.packName ? l.factor : '', Pack_Qty: l.packName ? l.units : '', Truck_No: clean_(data.Truck_No), Driver: clean_(data.Driver),
      Photos: clean_(data.Photos), Disc_Qty: l.dq || '', Disc_Amount: l.da || '', Vehicle_ID: clean_(data.Vehicle_ID), Status: 'معلق'
    };
    if (opts.editedBy) { row.Edited_By = opts.editedBy; row.Edited_At = new Date(); }
    appendObj_('Holds', row);
    applyHold_(row, 1);
  });
  return { success: true, id: id };
}
function dropHold_(lines) { lines.slice().reverse().forEach(h => { applyHold_(h, -1); deleteRow_('Holds', findById_('Holds', h.ID)._row); }); }
function saveHold_(data, user) {
  if (!data.ID) return createHold_(data, user, {});
  const old = openHold_(data.ID).map(h => Object.assign({}, h));
  dropHold_(old);
  try {
    const res = createHold_(data, user, { id: data.ID, user: old[0].User, editedBy: user.username });
    audit_(user, 'تعديل', 'Holds', data.ID, old, holdLines_(data.ID));
    return res;
  } catch (e) {
    old.forEach(h => { appendObj_('Holds', h); applyHold_(h, 1); });
    throw e;
  }
}
/** { id, ok, invoice: { نفس شكل الفاتورة بالسعر والكمية النهائيين }, reason } */
function decideHold_(data, user) {
  const lines = openHold_(data.id), done = { Decided_By: user.username, Decided_At: new Date(), Reason: clean_(data.reason) };
  const mark = o => lines.forEach(h => updateRow_('Holds', findById_('Holds', h.ID)._row, o));
  lines.forEach(h => applyHold_(h, -1));
  if (!data.ok) {
    mark(Object.assign({ Status: 'رجع' }, done));
    audit_(user, 'رجوع معاينة', 'Holds', data.id, null, { Party: lines[0].Party, Reason: done.Reason });
    return { success: true };
  }
  try {
    const res = createInvoice_(Object.assign({}, data.invoice, { ID: '', Type: lines[0].Type, Warehouse_ID: lines[0].Warehouse_ID }), user, {});
    mark(Object.assign({ Status: 'اعتمد', Invoice_ID: res.id }, done));
    audit_(user, 'اعتماد معاينة', 'Holds', data.id, null, { Party: lines[0].Party, Invoice_ID: res.id, Total: res.total });
    return res;
  } catch (e) {
    lines.forEach(h => applyHold_(h, 1));
    throw e;
  }
}
function deleteHold_(id, user) {
  const lines = openHold_(id).map(h => Object.assign({}, h));
  dropHold_(lines);
  audit_(user, 'حذف', 'Holds', id, lines, null);
  return { success: true };
}

/** حفظ صورة (عربية / بضاعة): على الجهاز في الأوفلاين، وفي Firestore في الأونلاين */
function uploadPhoto_(data, user) {
  const b64 = clean_(data.data).replace(/^data:[^,]+,/, '');
  if (!b64) throw new Error('لا توجد صورة');
  if (b64.length > 8 * 1024 * 1024) throw new Error('الصورة كبيرة جداً');
  const name = (clean_(data.name) || 'صورة') + ' - ' + HOST.formatDate(new Date(), tz_(), 'yyyy-MM-dd HH-mm-ss') + '.jpg';
  return { success: true, id: HOST.saveFile(name, 'image/jpeg', b64) };
}

/* ====================== حركات المخزون: نقل / هالك / جرد ====================== */

function editWithRollback_(sheetName, data, user, removeFn, createFn, toInput) {
  const old = findById_(sheetName, data.ID);
  if (!old) throw new Error('السجل غير موجود (ربما تم إقفال فترته)');
  const oldInput = toInput(old);
  removeFn(old);
  try {
    const res = createFn(data, user, { id: old.ID, user: old.User, editedBy: user.username });
    audit_(user, 'تعديل', sheetName, old.ID, old, findById_(sheetName, old.ID));
    return res;
  } catch (e) {
    createFn(oldInput, { username: old.User, role: 'admin' }, { id: old.ID, user: old.User, editedBy: old.Edited_By, editedAt: old.Edited_At });
    throw e;
  }
}

function saveStockMove_(data, user) {
  if (clean_(data.From_Warehouse) && clean_(data.To_Warehouse)) bookGuard_(whBook_(data.From_Warehouse), whBook_(data.To_Warehouse), 'تنقل بضاعة');
  if (data.ID) {
    const old = findById_('StockMoves', data.ID);
    if (old && data.Type === 'إضافة' && old.Type !== 'إضافة') throw new Error('إضافة المخزون لازم يكون ليها مصدر — سجّلها «إضافة مخزون» من صنف تاني (بتتحسب فرز)');
    return editWithRollback_('StockMoves', data, user, removeStockMove_, createStockMove_, moveInput_);
  }
  return createStockMove_(data, user, {});
}

function moveInput_(m) {
  const f = clean_(m.Pack_Name) ? (num_(m.Pack_Factor) || 1) : 1;
  return {
    Type: m.Type, Material_ID: m.Material_ID, From_Warehouse: m.From_Warehouse, To_Warehouse: m.To_Warehouse,
    Pack_Name: m.Type === 'جرد' ? '' : m.Pack_Name, Pack_Factor: m.Pack_Factor,
    Qty_Sent: num_(m.Qty_Sent) / f, Qty_Received: m.Type === 'جرد' ? '' : num_(m.Qty_Received) / f,
    Waste_Qty: num_(m.Waste_Qty) / f, Actual_Qty: m.Type === 'جرد' ? m.Qty_Received : '',
    Date: m.Date, Notes: m.Notes, Transport: m.Type === 'نقل' ? transportOf_(m.ID) : null
  };
}

function createStockMove_(data, user, opts) {
  const type = ['نقل', 'هالك', 'جرد', 'إضافة'].indexOf(data.Type) >= 0 ? data.Type : '';
  if (!type) throw new Error('نوع الحركة غير صالح');
  // إضافة جديدة من غير مصدر ممنوعة: لازم تتسجل فرز من صنف تاني (القديم يفضل يتعدل/يتحذف)
  if (type === 'إضافة' && !opts.id) throw new Error('إضافة المخزون لازم يكون ليها مصدر — سجّلها «إضافة مخزون» من صنف تاني (بتتحسب فرز)');
  const mat = findById_('Materials', data.Material_ID);
  if (!mat) throw new Error('اختر الصنف');
  const avg = matCost_(mat);
  const from = resolveWarehouse_(data.From_Warehouse);
  checkWh_(user, from.ID);
  const available = stockQty_(mat.ID, from.ID);
  const packName = type === 'جرد' ? '' : clean_(data.Pack_Name);
  const factor = packName ? packFactor_(mat, data) : 1;

  let tr = null;
  const obj = {
    Date: dateOf_(data.Date), Type: type, Material_ID: mat.ID, Material_Name: mat.Name,
    From_Warehouse: from.ID, To_Warehouse: '', Qty_Sent: '', Qty_Received: '', Waste_Qty: 0, Cost_Value: 0,
    Notes: clean_(data.Notes), Pack_Name: packName, Pack_Factor: packName ? factor : ''
  };

  if (type === 'نقل') {
    const to = resolveWarehouse_(data.To_Warehouse);
    if (to.ID === from.ID) throw new Error('اختر مخزنين مختلفين');
    const sent = round_(num_(data.Qty_Sent) * factor);
    if (sent <= 0) throw new Error('أدخل الكمية المرسلة');
    const received = data.Qty_Received === '' || data.Qty_Received === undefined || data.Qty_Received === null ? sent : round_(num_(data.Qty_Received) * factor);
    if (received < 0 || received > sent + 0.0001) throw new Error('الكمية المستلمة يجب أن تكون بين صفر والكمية المرسلة');
    if (sent > available + 0.0001) throw new Error('المتاح من ' + mat.Name + ' في ' + from.Name + ' هو ' + available + ' فقط');
    tr = transportInput_(data.Transport, sent, from, user, false);
    adjustStock_(mat.ID, from.ID, -sent);
    adjustStock_(mat.ID, to.ID, received);
    obj.To_Warehouse = to.ID; obj.Qty_Sent = sent; obj.Qty_Received = received; obj.Waste_Qty = round_(sent - received);
  } else if (type === 'هالك') {
    const qty = round_(num_(data.Waste_Qty) * factor);
    if (qty <= 0) throw new Error('أدخل كمية الهالك');
    if (qty > available + 0.0001) throw new Error('المتاح من ' + mat.Name + ' في ' + from.Name + ' هو ' + available + ' فقط');
    adjustStock_(mat.ID, from.ID, -qty);
    obj.Waste_Qty = qty;
  } else if (type === 'إضافة') {
    // إضافة مخزون من غير توريد: بتزوّد الرصيد بالتكلفة المتوسطة وبتتسجل هالك بالسالب (بتتخصم من الهالك)
    const qty = round_(num_(data.Qty_Received) * factor);
    if (qty <= 0) throw new Error('أدخل الكمية المضافة');
    adjustStock_(mat.ID, from.ID, qty);
    obj.Qty_Received = qty; obj.Waste_Qty = -qty;
  } else {
    if (data.Actual_Qty === '' || data.Actual_Qty === undefined || data.Actual_Qty === null) throw new Error('أدخل الرصيد الفعلي');
    const actual = round_(num_(data.Actual_Qty));
    if (actual < 0) throw new Error('الرصيد الفعلي لا يكون سالباً');
    const diff = round_(available - actual);
    if (Math.abs(diff) < 0.0001) throw new Error('الرصيد الفعلي مطابق للرصيد الدفتري');
    adjustStock_(mat.ID, from.ID, -diff);
    obj.Qty_Sent = available; obj.Qty_Received = actual; obj.Waste_Qty = diff;
  }
  obj.Cost_Value = round_(num_(obj.Waste_Qty) * avg, 2);
  stamp_(obj, opts, type === 'نقل' ? 'TR' : type === 'هالك' ? 'WS' : type === 'إضافة' ? 'AS' : 'AD', user);
  appendObj_('StockMoves', obj);
  if (tr) {
    try { addTransport_(tr, obj.ID, obj.Date, 'نقل ' + mat.Name + ' من ' + from.Name + ' إلى ' + findById_('Warehouses', obj.To_Warehouse).Name, opts, user); }
    catch (e) { removeTransport_(obj.ID); removeStockMove_(findById_('StockMoves', obj.ID)); throw e; }
  }
  return { success: true, id: obj.ID };
}

function removeStockMove_(m) {
  removeTransport_(m.ID);
  if (m.Type === 'نقل') {
    adjustStock_(m.Material_ID, m.From_Warehouse, num_(m.Qty_Sent));
    adjustStock_(m.Material_ID, m.To_Warehouse, -num_(m.Qty_Received));
  } else {
    adjustStock_(m.Material_ID, m.From_Warehouse, num_(m.Waste_Qty));
  }
  deleteRow_('StockMoves', findById_('StockMoves', m.ID)._row);
}

function deleteStockMove_(data, user) {
  const m = findById_('StockMoves', data.id);
  if (!m) throw new Error('الحركة غير موجودة');
  audit_(user, 'حذف', 'StockMoves', m.ID, m, null);
  removeStockMove_(m);
  return { success: true };
}

/* ====================== الفرز: خام مخلوط → أصناف مفروزة + هالك ====================== */

function sortRows_(batchId) {
  return readSheet_('Sorts').filter(r => String(r.Batch_ID) === String(batchId));
}

function sortInput_(rows) {
  const raw = rows.find(r => r.Role === 'خام');
  return {
    Warehouse_ID: raw.Warehouse_ID, Material_ID: raw.Material_ID, Qty: raw.Qty, Date: raw.Date, Notes: raw.Notes,
    Waste_Qty: raw.Waste_Qty,
    outputs: rows.filter(r => r.Role === 'ناتج').map(r => ({ Material_ID: r.Material_ID, Qty: r.Qty, Value: r.Value }))
  };
}

/* ---------- الفرز المستمر: استخلاص + تصفية ---------- */
const WEIGHT_UNITS_ = { 'كجم': 1, 'كيلو': 1, 'كيلوجرام': 1, 'كغ': 1, 'kg': 1, 'طن': 1000, 'ton': 1000, 'جرام': 0.001, 'جم': 0.001 };
/** تحويل كمية من وحدة لوحدة (للوزن فقط)، ولو مش ممكن ← null */
function convQty_(q, from, to) {
  from = clean_(from); to = clean_(to);
  if (from === to) return q;
  const a = WEIGHT_UNITS_[from], b = WEIGHT_UNITS_[to];
  return a && b ? q * a / b : null;
}
function pendingExtracts_(sourceId) {
  return readSheet_('Extracts').filter(r => String(r.Source_ID) === String(sourceId) && !clean_(r.Settle_ID));
}
function extractRows_(batchId) {
  return readSheet_('Extracts').filter(r => String(r.Batch_ID) === String(batchId));
}
function sortSource_(id) {
  const src = findById_('Materials', id);
  if (!src || src.For_Sorting !== 'نعم') throw new Error('اختر خلطة مخصصة للفرز');
  return src;
}

function saveExtract_(data, user) {
  if (!data.ID) return createExtract_(data, user, {});
  const old = extractRows_(data.ID);
  if (!old.length) throw new Error('عملية الاستخلاص غير موجودة');
  if (old.some(r => clean_(r.Settle_ID))) throw new Error('لا يمكن تعديل استخلاص بعد تصفيته');
  const oldInput = { Source_ID: old[0].Source_ID, Warehouse_ID: old[0].Warehouse_ID, Date: old[0].Date, Notes: old[0].Notes,
    outputs: old.map(r => ({ Material_ID: r.Material_ID, Qty: r.Qty, Price: r.Price })) };
  const oldGain = old.reduce((s, r) => s + num_(r.Gain), 0);
  removeExtract_(old);
  try {
    const res = createExtract_(data, user, { id: data.ID, user: old[0].User, editedBy: user.username });
    audit_(user, 'تعديل', 'Extracts', data.ID, old, extractRows_(data.ID));
    return res;
  } catch (e) {
    createExtract_(oldInput, { username: old[0].User, role: 'admin' }, { id: data.ID, user: old[0].User, editedBy: old[0].Edited_By, editedAt: old[0].Edited_At, gain: oldGain });
    throw e;
  }
}

function createExtract_(data, user, opts) {
  const wh = resolveWarehouse_(data.Warehouse_ID);
  checkWh_(user, wh.ID);
  const src = sortSource_(data.Source_ID);
  const isAdmin = user.role === 'admin';
  const outs = (Array.isArray(data.outputs) ? data.outputs : []).map((o, i) => {
    const mat = findById_('Materials', o.Material_ID);
    if (!mat) throw new Error('اختر الصنف في سطر ' + (i + 1));
    if (mat.ID === src.ID || mat.For_Sorting === 'نعم') throw new Error('الناتج لا يكون خلطة فرز (' + mat.Name + ')');
    const q = round_(num_(o.Qty));
    if (q <= 0) throw new Error('الكمية في سطر ' + (i + 1) + ' (' + mat.Name + ') يجب أن تكون أكبر من صفر');
    const own = isAdmin && o.Price !== '' && o.Price !== undefined && o.Price !== null;
    const price = own ? num_(o.Price) : num_(mat.Extract_Price);
    if (price < 0) throw new Error('السعر غير صالح في سطر ' + (i + 1));
    if (!own && price <= 0) throw new Error('حدد سعر الاستخلاص للصنف ' + mat.Name + ' من لوحة الأسعار');
    return { mat: mat, qty: q, price: price, value: round_(q * price, 2) };
  });
  if (!outs.length) throw new Error('أضف صنفاً مستخلصاً واحداً على الأقل');
  const ids = outs.map(o => o.mat.ID);
  if (ids.some((x, i) => ids.indexOf(x) !== i)) throw new Error('الصنف مكرر، اجمع كميته في سطر واحد');

  // المكسب المتحفظ: لا مكسب إلا لما قيمة النواتج من آخر تصفية تعدّي تكلفة الخلطة اللي ما اتصفتش
  let gain = 0;
  if (opts.gain !== undefined) gain = opts.gain;
  else {
    const pend = pendingExtracts_(src.ID);
    const pendValue = pend.reduce((s, r) => s + num_(r.Value), 0) + outs.reduce((s, o) => s + o.value, 0);
    const recognized = pend.reduce((s, r) => s + num_(r.Gain), 0);
    const cost = Math.max(num_(src.Stock), 0) * matCost_(src);
    gain = Math.max(round_(Math.max(pendValue - cost, 0) - recognized, 2), 0);
  }

  const batch = opts.id || newId_('EX');
  const date = dateOf_(data.Date);
  const notes = clean_(data.Notes);
  const created = [];
  try {
    outs.forEach((o, i) => {
      const mat = findById_('Materials', o.mat.ID);
      const mAvg = matCost_(mat);
      const base = Math.max(num_(mat.Stock), 0);
      updateRow_('Materials', mat._row, { Avg_Cost: round_((base * mAvg + o.value) / (base + o.qty), 6) });
      adjustStock_(mat.ID, wh.ID, o.qty);
      const obj = { ID: batch + '-' + (i + 1), Batch_ID: batch, Date: date, Source_ID: src.ID, Source_Name: src.Name, Warehouse_ID: wh.ID,
        Material_ID: mat.ID, Material_Name: mat.Name, Qty: o.qty, Price: o.price, Value: o.value, Gain: i === 0 ? gain : 0, Settle_ID: '',
        Notes: notes, User: opts.user || user.username };
      if (opts.editedBy) { obj.Edited_By = opts.editedBy; obj.Edited_At = opts.editedAt || new Date(); }
      appendObj_('Extracts', obj);
      created.push(obj);
    });
  } catch (e) {
    removeExtract_(created.map(c => findById_('Extracts', c.ID)).filter(Boolean));
    throw e;
  }
  return { success: true, id: batch, gain: gain };
}

function removeExtract_(rows) {
  rows.slice().reverse().forEach(r => {
    const mat = findById_('Materials', r.Material_ID);
    if (mat) {
      const stock = num_(mat.Stock), q = num_(r.Qty), remaining = stock - q;
      if (remaining > 0) updateRow_('Materials', mat._row, { Avg_Cost: round_(Math.max(stock * num_(mat.Avg_Cost) - num_(r.Value), 0) / remaining, 6) });
      adjustStock_(mat.ID, clean_(r.Warehouse_ID) || mainWarehouseId_(), -q);
    }
    deleteRow_('Extracts', findById_('Extracts', r.ID)._row);
  });
}

function deleteExtract_(id, user) {
  let rows = extractRows_(id);
  if (!rows.length) { const r = findById_('Extracts', id); if (r) rows = extractRows_(r.Batch_ID); }
  if (!rows.length) throw new Error('عملية الاستخلاص غير موجودة');
  if (rows.some(r => clean_(r.Settle_ID))) throw new Error('لا يمكن حذف استخلاص بعد تصفيته (احذف التصفية الأول)');
  audit_(user, 'حذف', 'Extracts', rows[0].Batch_ID, rows, null);
  removeExtract_(rows);
  return { success: true };
}

/** تصفية: المدير يقرر إن كمية من الخلطة اتفرزت ← نسبة الاستخراج والهالك ومكسب/خسارة الكمية دي */
function saveSettlement_(data, user) {
  const src = sortSource_(data.Source_ID);
  const wh = resolveWarehouse_(data.Warehouse_ID);
  const qty = round_(num_(data.Qty));
  if (qty <= 0) throw new Error('أدخل الكمية اللي اتفرزت');
  const available = stockQty_(src.ID, wh.ID);
  if (qty > available + 0.0001) throw new Error('المتبقي من ' + src.Name + ' في ' + wh.Name + ' هو ' + available + ' ' + src.Unit + ' فقط');
  const avg = matCost_(src);
  const cost = round_(qty * avg, 2);
  const pend = pendingExtracts_(src.ID);
  let outQty = 0;
  pend.forEach(r => { const m = findById_('Materials', r.Material_ID); const c = convQty_(num_(r.Qty), m ? m.Unit : '', src.Unit); if (c !== null) outQty += c; });
  outQty = round_(outQty, 3);
  const outValue = round_(pend.reduce((s, r) => s + num_(r.Value), 0), 2);
  const early = round_(pend.reduce((s, r) => s + num_(r.Gain), 0), 2);
  const id = newId_('STL');
  const obj = { ID: id, Date: dateOf_(data.Date), Source_ID: src.ID, Source_Name: src.Name, Warehouse_ID: wh.ID, Qty: qty, Cost: cost,
    Out_Qty: outQty, Out_Value: outValue, Early_Gain: early, Gain: round_(outValue - cost - early, 2), Notes: clean_(data.Notes), User: user.username };
  adjustStock_(src.ID, wh.ID, -qty);
  appendObj_('Settlements', obj);
  pend.forEach(r => updateRow_('Extracts', r._row, { Settle_ID: id }));
  audit_(user, 'تصفية', 'Settlements', id, null, obj);
  return { success: true, id: id, settlement: obj };
}

function deleteSettlement_(id, user) {
  const st = findById_('Settlements', id);
  if (!st) throw new Error('التصفية غير موجودة');
  const mine = readSheet_('Settlements').filter(r => String(r.Source_ID) === String(st.Source_ID));
  if (mine[mine.length - 1].ID !== st.ID) throw new Error('احذف آخر تصفية للخلطة دي الأول');
  const src = findById_('Materials', st.Source_ID);
  if (src) {
    const stock = Math.max(num_(src.Stock), 0), q = num_(st.Qty);
    updateRow_('Materials', src._row, { Avg_Cost: round_((stock * num_(src.Avg_Cost) + num_(st.Cost)) / (stock + q), 6) });
    adjustStock_(src.ID, clean_(st.Warehouse_ID) || mainWarehouseId_(), q);
  }
  readSheet_('Extracts').filter(r => String(r.Settle_ID) === String(st.ID)).forEach(r => updateRow_('Extracts', r._row, { Settle_ID: '' }));
  audit_(user, 'حذف', 'Settlements', st.ID, st, null);
  deleteRow_('Settlements', findById_('Settlements', st.ID)._row);
  return { success: true };
}

function removeSort_(rows) {
  rows.slice().reverse().forEach(r => {
    const mat = findById_('Materials', r.Material_ID);
    const whId = clean_(r.Warehouse_ID) || mainWarehouseId_();
    if (mat) {
      if (r.Role === 'ناتج') {
        const stock = num_(mat.Stock), q = num_(r.Qty), remaining = stock - q;
        if (remaining > 0) updateRow_('Materials', mat._row, { Avg_Cost: round_(Math.max(stock * num_(mat.Avg_Cost) - num_(r.Value), 0) / remaining, 6) });
        adjustStock_(mat.ID, whId, -q);
      } else {
        // رجّع قيمة الكمية المفروزة للأصل
        const stock = Math.max(num_(mat.Stock), 0), q = num_(r.Qty), v = r.Value === '' || r.Value === undefined || r.Value === null ? q * num_(mat.Avg_Cost) : num_(r.Value);
        if (stock + q > 0) updateRow_('Materials', mat._row, { Avg_Cost: round_((stock * num_(mat.Avg_Cost) + v) / (stock + q), 6) });
        adjustStock_(mat.ID, whId, q);
      }
    }
    deleteRow_('Sorts', findById_('Sorts', r.ID)._row);
  });
}

/* الفرز: أي صنف يتفرز منه أصناف (موجودة أو جديدة) بسعر بيتكتب يدوي.
   الأصل بيتخصم منه الكمية المفروزة (النواتج + الهالك) وقيمتها (النواتج بسعرها + الهالك بمتوسطه)،
   فالتكلفة بتنتقل من الأصل للنواتج من غير مكسب، والهالك بس هو اللي بيتحسب خسارة فرز. */
function saveSort_(data, user) {
  if (!data.ID && clean_(data.From_Add)) {
    // إضافة قديمة من غير مصدر ← بتتشال وتتسجل فرز من المصدر (لو الفرز فشل العملية كلها بتترجع)
    const mv = findById_('StockMoves', data.From_Add);
    if (!mv || mv.Type !== 'إضافة') throw new Error('حركة الإضافة مش موجودة');
    audit_(user, 'تحويل لفرز', 'StockMoves', mv.ID, mv, null);
    removeStockMove_(mv);
  }
  if (!data.ID) return createSort_(data, user, {});
  const old = sortRows_(data.ID);
  if (!old.length) throw new Error('عملية الفرز غير موجودة');
  const raw = old.find(r => r.Role === 'خام');
  const oldInput = { Source_ID: raw.Material_ID, Warehouse_ID: raw.Warehouse_ID, Date: raw.Date, Notes: raw.Notes, Waste_Qty: raw.Waste_Qty,
    outputs: old.filter(r => r.Role !== 'خام').map(r => ({ Material_ID: r.Material_ID, Qty: r.Qty, Price: num_(r.Qty) ? num_(r.Value) / num_(r.Qty) : 0 })) };
  removeSort_(old);
  try {
    const res = createSort_(data, user, { id: data.ID, user: raw.User, editedBy: user.username });
    audit_(user, 'تعديل', 'Sorts', data.ID, old, sortRows_(data.ID));
    return res;
  } catch (e) {
    createSort_(oldInput, { username: raw.User, role: 'admin' }, { id: data.ID, user: raw.User, editedBy: raw.Edited_By, editedAt: raw.Edited_At, force: true });
    throw e;
  }
}

function createSort_(data, user, opts) {
  const wh = resolveWarehouse_(data.Warehouse_ID);
  checkWh_(user, wh.ID);
  const src = findById_('Materials', data.Source_ID);
  if (!src) throw new Error('اختر الصنف اللي هيتفرز');
  const outs = (Array.isArray(data.outputs) ? data.outputs : []).map((o, i) => {
    const mat = findById_('Materials', o.Material_ID);
    if (!mat) throw new Error('اختر الناتج في سطر ' + (i + 1));
    if (mat.ID === src.ID) throw new Error('الناتج لازم يكون صنف غير الأصل');
    const q = round_(num_(o.Qty));
    if (q <= 0) throw new Error('كمية ' + mat.Name + ' لازم تكون أكبر من صفر');
    const price = num_(o.Price);
    if (price < 0) throw new Error('سعر ' + mat.Name + ' غير صالح');
    const inSrc = convQty_(q, mat.Unit, src.Unit);
    if (inSrc === null) throw new Error('وحدة ' + mat.Name + ' (' + mat.Unit + ') لازم تتحول لوحدة ' + src.Name + ' (' + src.Unit + ')');
    return { mat, qty: q, price, value: round_(q * price, 2), inSrc };
  });
  if (!outs.length) throw new Error('أضف ناتج واحد على الأقل');
  const ids = outs.map(o => o.mat.ID);
  if (ids.some((x, i) => ids.indexOf(x) !== i)) throw new Error('الناتج مكرر، اجمع كميته في سطر واحد');
  const waste = round_(num_(data.Waste_Qty));
  if (waste < 0) throw new Error('الهالك غير صالح');
  const consumed = round_(outs.reduce((s, o) => s + o.inSrc, 0) + waste, 3);
  const available = stockQty_(src.ID, wh.ID);
  if (consumed > available + 0.0001) throw new Error('المتاح من ' + src.Name + ' في ' + wh.Name + ' هو ' + available + ' ' + src.Unit + ' فقط');
  const srcAvg = matCost_(src), srcStock = Math.max(num_(src.Stock), 0), srcValue = srcStock * srcAvg;
  const outValue = round_(outs.reduce((s, o) => s + o.value, 0), 2), wasteCost = round_(waste * srcAvg, 2);
  const rem0 = srcStock - consumed;
  // اللي بيطلع من الأصل = النواتج + الهالك، ولو الأصل خلص كله بيطلع بقيمته كلها (الفرق خسارة/مكسب فرز)
  const inValue = round_(rem0 > 0.0001 ? Math.min(outValue + wasteCost, srcValue) : srcValue + Math.max(-rem0, 0) * srcAvg, 2);
  if (!opts.force && outValue + wasteCost > srcValue + 0.5) throw new Error('قيمة النواتج والهالك (' + round_(outValue + wasteCost, 2) + ') أكبر من قيمة ' + src.Name + ' كله (' + round_(srcValue, 2) + ') — قلّل الأسعار');
  const batch = opts.id || newId_('SRT');
  const date = dateOf_(data.Date), notes = clean_(data.Notes);
  const rem = srcStock - consumed;
  updateRow_('Materials', src._row, { Avg_Cost: rem > 0.0001 ? round_(Math.max(srcValue - inValue, 0) / rem, 6) : srcAvg });
  adjustStock_(src.ID, wh.ID, -consumed);
  const stamp = o => { if (opts.editedBy) { o.Edited_By = opts.editedBy; o.Edited_At = opts.editedAt || new Date(); } return o; };
  appendObj_('Sorts', stamp({ ID: batch + '-0', Batch_ID: batch, Date: date, Role: 'خام', Material_ID: src.ID, Material_Name: src.Name, Warehouse_ID: wh.ID,
    Qty: consumed, Value: inValue, Waste_Qty: waste, Notes: notes, User: opts.user || user.username }));
  outs.forEach((o, i) => {
    const mat = findById_('Materials', o.mat.ID), mAvg = matCost_(mat), base = Math.max(num_(mat.Stock), 0);
    updateRow_('Materials', mat._row, { Avg_Cost: round_((base * mAvg + o.value) / (base + o.qty), 6) });
    adjustStock_(mat.ID, wh.ID, o.qty);
    appendObj_('Sorts', stamp({ ID: batch + '-' + (i + 1), Batch_ID: batch, Date: date, Role: 'ناتج', Material_ID: mat.ID, Material_Name: mat.Name, Warehouse_ID: wh.ID,
      Qty: o.qty, Value: o.value, Waste_Qty: '', Notes: notes, User: opts.user || user.username }));
  });
  return { success: true, id: batch, consumed: consumed, value: inValue };
}

function deleteSort_(id, user) {
  let rows = sortRows_(id);
  if (!rows.length) { const r = findById_('Sorts', id); if (r) rows = sortRows_(r.Batch_ID); }
  if (!rows.length) throw new Error('عملية الفرز غير موجودة');
  audit_(user, 'حذف', 'Sorts', rows[0].Batch_ID, rows, null);
  removeSort_(rows);
  return { success: true };
}

/* ====================== حفظ / تعديل سجل بسيط ====================== */

/* ====================== مصاريف النقل المرتبطة بفاتورة أو نقل بين المخازن ====================== */

/** يحسب ويتحقق من بيانات مصاريف النقل قبل أي كتابة (null = لا يوجد نقل) */
function transportInput_(t, qty, wh, user, allowInCost) {
  if (!t) return null;
  const mode = ['unit', 'ton'].indexOf(t.Mode) >= 0 ? t.Mode : 'fixed';
  const rate = round_(num_(t.Rate), 4);
  const amount = mode === 'fixed' ? round_(num_(t.Amount), 2) : round_(rate * num_(qty) / (mode === 'ton' ? 1000 : 1), 2);
  if (amount <= 0) return null;
  const credit = t.Credit === true || t.Credit === 'نعم';
  const party = clean_(t.Party);
  if (credit && !party) throw new Error('اكتب اسم الناقل لتسجيل مصاريف النقل آجلاً على حسابه');
  let money = { Cashbox_ID: '', Advance_Holder: '', Partner_ID: '' };
  if (!credit) { money = resolveMoney_(t, wh, true, true); checkMoney_(user, money); }
  return { amount: amount, mode: mode, rate: mode === 'fixed' ? '' : rate, credit: credit, party: party, inCost: !!(allowInCost && (t.In_Cost === true || t.In_Cost === 'نعم')), money: money, wh: wh.ID, vehicle: clean_(t.Vehicle_ID) };
}

function addTransport_(tr, refId, date, desc, opts, user) {
  if (tr.party) ensureParty_(tr.party, 'مورد');
  appendObj_('Expenses', {
    ID: newId_('EXP'), Date: date, Category: 'نقل', Description: desc, Amount: tr.amount, Notes: '', User: opts.user || user.username,
    Cashbox_ID: tr.money.Cashbox_ID, Advance_Holder: tr.money.Advance_Holder, Partner_ID: tr.money.Partner_ID, Warehouse_ID: tr.wh,
    Ref_ID: refId, Party: tr.party, Credit: tr.credit ? 'نعم' : '', In_Cost: tr.inCost ? 'نعم' : '', Rate_Mode: tr.mode, Rate: tr.rate, Vehicle_ID: tr.vehicle || ''
  });
}

function transportOf_(refId) {
  const e = readSheet_('Expenses').find(x => String(x.Ref_ID || '') === String(refId));
  if (!e) return null;
  return { Mode: e.Rate_Mode || 'fixed', Rate: e.Rate, Amount: e.Amount, Party: e.Party, Credit: e.Credit === 'نعم', In_Cost: e.In_Cost === 'نعم', Vehicle_ID: e.Vehicle_ID,
    Cashbox_ID: e.Cashbox_ID, Advance_Holder: e.Advance_Holder, Partner_ID: e.Partner_ID };
}

/* الضريبة: سطر واحد لكل فاتورة. على البيع العميل بيدفعها وإحنا بنوردها، وعلى الشراء بندفعها للمورد ونخصمها.
   حساب «مصلحة الضرائب» = ضريبة المبيعات − ضريبة المشتريات − اللي اتورد بسندات صرف ليها.
   لو الفاتورة اتدفعت كاملة الضريبة بتتدفع معاها من نفس الخزنة. */
const TAX_PARTY = 'مصلحة الضرائب';
function addTax_(data, invId, date, type, party, total, paid, money, opts, user) {
  const rate = round_(num_(data.Tax_Rate), 2);
  if (!rate) return;
  if (settingValue_('Tax_On') !== 'نعم') throw new Error('الضرايب مقفولة من الإعدادات');
  if (rate < 0 || rate > 100) throw new Error('نسبة الضريبة غير صالحة');
  const amount = round_(total * rate / 100, 2);
  if (amount <= 0) return;
  ensureParty_(TAX_PARTY, 'مورد');
  const full = paid >= total - 0.001 && !money.Advance_Holder && !money.Partner_ID;
  appendObj_('Taxes', { ID: 'TAX-' + invId, Date: date, Ref_ID: invId, Kind: type === 'بيع' ? 'مبيعات' : 'مشتريات', Party: party, Base: total, Rate: rate, Amount: amount,
    Paid: full ? amount : 0, Cashbox_ID: full ? money.Cashbox_ID : '', Advance_Holder: full ? money.Advance_Holder : '', Partner_ID: full ? money.Partner_ID : '', User: opts.user || user.username });
}
function taxOf_(refId) { const t = readSheet_('Taxes').find(x => String(x.Ref_ID) === String(refId)); return t ? num_(t.Rate) : ''; }
function removeTax_(refId) { readSheet_('Taxes').filter(x => String(x.Ref_ID) === String(refId)).reverse().forEach(x => deleteRow_('Taxes', x._row)); }

function removeTransport_(refId) {
  readSheet_('Expenses').filter(x => String(x.Ref_ID || '') === String(refId)).reverse().forEach(x => deleteRow_('Expenses', x._row));
}

function notLinked_(id) {
  const e = findById_('Expenses', id);
  if (e && clean_(e.Ref_ID)) throw new Error('هذا مصروف نقل مرتبط بفاتورة أو حركة نقل، عدّله أو احذفه من الفاتورة / الحركة نفسها');
}

function upsert_(sheetName, data, obj, prefix, user) {
  if (data.ID) {
    const old = findById_(sheetName, data.ID);
    if (!old) throw new Error('السجل غير موجود (ربما تم إقفال فترته)');
    obj.Edited_By = user.username;
    obj.Edited_At = new Date();
    updateRow_(sheetName, old._row, obj);
    audit_(user, 'تعديل', sheetName, old.ID, old, findById_(sheetName, old.ID));
    return { success: true, id: old.ID };
  }
  obj.ID = newId_(prefix);
  obj.User = user.username;
  appendObj_(sheetName, obj);
  return { success: true, id: obj.ID };
}

/* ====================== النقدية ====================== */

function savePayment_(data, user) {
  const party = clean_(data.Party);
  const amount = round_(num_(data.Amount), 2);
  if (!party) throw new Error('اختر الطرف');
  if (amount <= 0) throw new Error('أدخل المبلغ');
  const type = data.Type === 'صرف' ? 'صرف' : 'قبض';
  const money = resolveMoney_(data, null, type === 'صرف', true);
  checkMoney_(user, money);
  ensureParty_(party, type === 'صرف' ? 'مورد' : 'عميل');
  return upsert_('Payments', data, { Date: dateOf_(data.Date), Party: party, Type: type, Amount: amount, Notes: clean_(data.Notes), Cashbox_ID: money.Cashbox_ID, Advance_Holder: money.Advance_Holder, Partner_ID: money.Partner_ID }, 'PAY', user);
}

function saveExpense_(data, user) {
  if (data.ID) notLinked_(data.ID);
  const desc = clean_(data.Description);
  const category = clean_(data.Category);
  const amount = round_(num_(data.Amount), 2);
  if (!desc && !category) throw new Error('أدخل التصنيف أو البيان');
  if (amount <= 0) throw new Error('أدخل المبلغ');
  const money = resolveMoney_(data, null, true, true);
  checkMoney_(user, money);
  let whId = clean_(data.Warehouse_ID);
  if (!whId && money.Cashbox_ID) {
    const cb = findById_('Cashboxes', money.Cashbox_ID);
    whId = cb ? clean_(cb.Warehouse_ID) : '';
  }
  return upsert_('Expenses', data, { Date: dateOf_(data.Date), Category: category, Description: desc || category, Amount: amount, Notes: clean_(data.Notes), Cashbox_ID: money.Cashbox_ID, Advance_Holder: money.Advance_Holder, Partner_ID: money.Partner_ID, Warehouse_ID: whId, Vehicle_ID: clean_(data.Vehicle_ID) }, 'EXP', user);
}

/** جرد الخزنة: الفرق بين الموجود فعلاً والرصيد الدفتري يدخل الخزنة والربح */
function saveCashCount_(data, user) {
  const cb = findById_('Cashboxes', clean_(data.Cashbox_ID));
  if (!cb) throw new Error('اختر الخزنة');
  const type = data.Type === 'زيادة' ? 'زيادة' : data.Type === 'عجز' ? 'عجز' : '';
  if (!type) throw new Error('نوع الفرق غير صالح');
  const amount = round_(num_(data.Amount), 2);
  if (amount <= 0) throw new Error('الرصيد الفعلي مطابق للدفتري، مفيش فرق يتسجل');
  return upsert_('CashCounts', data, { Date: dateOf_(data.Date), Cashbox_ID: cb.ID, Type: type, Amount: amount, Book: round_(num_(data.Book), 2), Actual: round_(num_(data.Actual), 2), Notes: clean_(data.Notes) }, 'CC', user);
}

/* ====================== الأصول الثابتة ====================== */

/** الإهلاك المتراكم للأصل لحد يوم (yyyy-MM-dd) — نفس الحساب في التطبيق */
function assetAccum_(a, day) {
  const start = dayKey_(a.Purchase_Date);
  if (!start || !day || day < start) return 0;
  const disp = a.Status === 'مباع' ? dayKey_(a.Disposal_Date) : '';
  const end = disp && disp < day ? disp : day;
  const base = Math.max(num_(a.Cost) - num_(a.Salvage), 0), life = num_(a.Life_Months);
  if (!base || life <= 0) return 0;
  const days = (Date.UTC(+end.slice(0, 4), +end.slice(5, 7) - 1, +end.slice(8, 10)) - Date.UTC(+start.slice(0, 4), +start.slice(5, 7) - 1, +start.slice(8, 10))) / 86400000;
  return Math.min(base, round_(base / life * days / 30.4375, 2));
}

function assetInput_(data) {
  const name = clean_(data.Name);
  if (!name) throw new Error('اكتب اسم الأصل');
  const cost = round_(num_(data.Cost), 2);
  if (cost <= 0) throw new Error('أدخل تكلفة الأصل');
  const salvage = round_(num_(data.Salvage), 2);
  if (salvage < 0 || salvage >= cost) throw new Error('قيمة الخردة في آخر العمر لازم تكون أقل من التكلفة');
  const life = Math.round(num_(data.Life_Months));
  if (life <= 0) throw new Error('أدخل العمر الإنتاجي');
  const date = dateOf_(data.Purchase_Date);
  return { Name: name, Category: clean_(data.Category), Purchase_Date: date, Cost: cost, Salvage: salvage, Life_Months: life, Warehouse_ID: clean_(data.Warehouse_ID), Opening: data.Opening ? 'نعم' : '', Notes: clean_(data.Notes) };
}

/** فلوس الشراء/البيع: من خزنة أو سلفة أو شريك، أو آجل على طرف */
function assetMoney_(data, user, type) {
  if (data.Credit) {
    const party = clean_(data.Party);
    if (!party) throw new Error('اكتب اسم ' + (type === 'شراء' ? 'البائع' : 'المشتري') + ' للآجل');
    ensureParty_(party, type === 'شراء' ? 'مورد' : 'عميل');
    return { Cashbox_ID: '', Advance_Holder: '', Partner_ID: '', Party: party, Credit: 'نعم' };
  }
  const m = resolveMoney_(data, null, true, true);
  checkMoney_(user, m);
  return Object.assign(m, { Party: clean_(data.Party), Credit: '' });
}

function saveAsset_(data, user) {
  const obj = assetInput_(data);
  const existing = data.ID ? findById_('Assets', data.ID) : null;
  if (data.ID && !existing) throw new Error('الأصل غير موجود');
  if (existing && existing.Status === 'مباع') throw new Error('الأصل اتباع، الغي البيع الأول لو عايز تعدله');
  const buy = existing ? readSheet_('AssetTx').find(t => String(t.Asset_ID) === existing.ID && t.Type === 'شراء') : null;
  if (existing && existing.Opening !== 'نعم' && !buy && (num_(existing.Cost) !== obj.Cost || dayKey_(existing.Purchase_Date) !== dayKey_(obj.Purchase_Date)))
    throw new Error('حركة شراء الأصل في فترة مقفلة، مينفعش تغيّر التكلفة أو التاريخ');
  if (existing) {
    updateRow_('Assets', existing._row, obj);
    audit_(user, 'تعديل', 'Assets', existing.ID, existing, findById_('Assets', existing.ID));
  } else {
    obj.ID = newId_('FA'); obj.Status = ''; obj.Created_At = new Date();
    appendObj_('Assets', obj);
  }
  const id = existing ? existing.ID : obj.ID;
  // أصل مملوك قبل البرنامج: من غير فلوس (يدخل رأس المال الافتتاحي)
  if (obj.Opening === 'نعم') { if (buy) deleteRow_('AssetTx', findById_('AssetTx', buy.ID)._row); return { success: true, id: id }; }
  if (buy || !existing || existing.Opening === 'نعم') {
    const money = assetMoney_(data, user, 'شراء');
    const tx = Object.assign({ Date: obj.Purchase_Date, Asset_ID: id, Asset_Name: obj.Name, Type: 'شراء', Amount: obj.Cost, Notes: obj.Notes }, money);
    if (buy) { tx.Edited_By = user.username; tx.Edited_At = new Date(); updateRow_('AssetTx', findById_('AssetTx', buy.ID)._row, tx); }
    else { tx.ID = newId_('FAT'); tx.User = user.username; appendObj_('AssetTx', tx); }
  }
  return { success: true, id: id };
}

function sellAsset_(data, user) {
  const a = findById_('Assets', data.Asset_ID);
  if (!a) throw new Error('الأصل غير موجود');
  if (a.Status === 'مباع') throw new Error('الأصل اتباع قبل كده');
  const price = round_(num_(data.Amount), 2);
  if (price < 0) throw new Error('سعر البيع غير صالح');
  const date = dateOf_(data.Date);
  if (dayKey_(date) < dayKey_(a.Purchase_Date)) throw new Error('تاريخ البيع قبل تاريخ الشراء');
  const money = price ? assetMoney_(data, user, 'بيع') : { Cashbox_ID: '', Advance_Holder: '', Partner_ID: '', Party: '', Credit: '' };
  updateRow_('Assets', a._row, { Status: 'مباع', Disposal_Date: date, Disposal_Price: price });
  if (price) appendObj_('AssetTx', Object.assign({ ID: newId_('FAT'), Date: date, Asset_ID: a.ID, Asset_Name: a.Name, Type: 'بيع', Amount: price, Notes: clean_(data.Notes), User: user.username }, money));
  audit_(user, price ? 'بيع أصل' : 'تكهين أصل', 'Assets', a.ID, null, { date: dayKey_(date), price: price });
  return { success: true, id: a.ID };
}

/** إلغاء البيع (حذف حركة البيع) أو حذف الأصل كله مع حركة شرائه */
function deleteAssetTx_(id, user) {
  const t = findById_('AssetTx', id);
  if (!t) throw new Error('الحركة غير موجودة');
  if (t.Type === 'شراء') return deleteAsset_(t.Asset_ID, user);
  return unsellAsset_(t.Asset_ID, user);
}

/** إلغاء بيع / تكهين الأصل */
function unsellAsset_(id, user) {
  const a = findById_('Assets', id);
  if (!a) throw new Error('الأصل غير موجود');
  if (a.Status !== 'مباع') throw new Error('الأصل مش مباع');
  let lastCut = '';
  readSheet_('Periods').forEach(p => { const k = dayKey_(p.Cutoff); if (k > lastCut) lastCut = k; });
  if (lastCut && dayKey_(a.Disposal_Date) <= lastCut) throw new Error('البيع في فترة مقفلة، مينفعش يتلغي');
  const sale = readSheet_('AssetTx').find(t => String(t.Asset_ID) === a.ID && t.Type === 'بيع');
  audit_(user, 'إلغاء بيع أصل', 'Assets', a.ID, { Disposal_Date: a.Disposal_Date, Disposal_Price: a.Disposal_Price }, null);
  if (sale) deleteRow_('AssetTx', findById_('AssetTx', sale.ID)._row);
  updateRow_('Assets', findById_('Assets', a.ID)._row, { Status: '', Disposal_Date: '', Disposal_Price: '' });
  return { success: true };
}

function deleteAsset_(id, user) {
  const a = findById_('Assets', id);
  if (!a) throw new Error('الأصل غير موجود');
  const txs = readSheet_('AssetTx').filter(t => String(t.Asset_ID) === a.ID);
  if (a.Status === 'مباع') throw new Error('الغي البيع الأول');
  if (a.Opening !== 'نعم' && !txs.some(t => t.Type === 'شراء')) throw new Error('شراء الأصل في فترة مقفلة، مينفعش يتحذف (بيعه أو كهّنه)');
  audit_(user, 'حذف', 'Assets', a.ID, a, null);
  txs.slice().reverse().forEach(t => deleteRow_('AssetTx', findById_('AssetTx', t.ID)._row));
  deleteRow_('Assets', findById_('Assets', a.ID)._row);
  return { success: true };
}

const WRITE_OFF_TYPES = ['خصم مسموح', 'دين معدوم', 'خصم مكتسب'];
/** شطب / خصم على حساب عميل أو مورد */
function saveWriteOff_(data, user) {
  const party = clean_(data.Party);
  if (!party) throw new Error('اختر الطرف');
  const type = WRITE_OFF_TYPES.indexOf(data.Type) >= 0 ? data.Type : '';
  if (!type) throw new Error('اختر نوع الشطب');
  const amount = round_(num_(data.Amount), 2);
  if (amount <= 0) throw new Error('أدخل المبلغ');
  ensureParty_(party, type === 'خصم مكتسب' ? 'مورد' : 'عميل');
  return upsert_('WriteOffs', data, { Date: dateOf_(data.Date), Party: party, Type: type, Amount: amount, Notes: clean_(data.Notes) }, 'WO', user);
}

/** بداية مراجعة رأس المال: { date: يوم ، value: حقوق الملكية في نهاية اليوم ده } */
function setEquityBase_(data, user) {
  const date = dayKey_(data.date);
  if (!date) throw new Error('حدد التاريخ');
  const base = { date: date, value: round_(num_(data.value), 2), by: user.username, at: new Date().toISOString() };
  saveSetting_('Equity_Base', JSON.stringify(base));
  audit_(user, 'اعتماد رأس المال', 'Settings', 'Equity_Base', null, base);
  return { success: true };
}

/* ====================== تجهيز الشركة: أرصدة البداية ====================== */

/** علامة إن خطوة من خطوات التجهيز خلصت (Setup في الإعدادات) */
function setupMark_(key) {
  let s = {};
  try { s = JSON.parse(settingValue_('Setup') || '{}') || {}; } catch (e) { s = {}; }
  if (typeof s !== 'object' || Array.isArray(s)) s = {};
  s[key] = new Date().toISOString();
  saveSetting_('Setup', JSON.stringify(s));
}

/** فلوس البداية: اللي حطه كل شريك (أو اتسلفته الشركة) + اللي كان في الخزنة قبل البرنامج */
function saveOpeningCash_(data, user) {
  const cb = findById_('Cashboxes', clean_(data.Cashbox_ID) || generalCashboxId_());
  if (!cb) throw new Error('الخزنة غير موجودة');
  const deps = (Array.isArray(data.deposits) ? data.deposits : [])
    .map(d => ({ p: findById_('Partners', d.Partner_ID), amount: round_(num_(d.Amount), 2) }))
    .filter(d => d.amount);
  deps.forEach(d => {
    if (!d.p) throw new Error('الشريك غير موجود');
    if (d.amount < 0) throw new Error('اكتب المبلغ اللي حطه ' + d.p.Name + ' بالموجب');
  });
  const hasOpen = data.Opening !== undefined && data.Opening !== null && clean_(data.Opening) !== '';
  const open = hasOpen ? round_(num_(data.Opening), 2) : 0;
  if (open < 0) throw new Error('الفلوس اللي كانت في الخزنة متبقاش بالسالب');
  const changeOpen = hasOpen && Math.abs(num_(cb.Opening_Balance) - open) > 0.001;
  if (!deps.length && !changeOpen && !data.confirm) throw new Error('اكتب المبلغ اللي حطه كل شريك أو اللي كان في الخزنة');
  deps.forEach(d => createPartnerTx_({ Partner_ID: d.p.ID, Type: 'إيداع', Amount: d.amount, Cashbox_ID: cb.ID, Date: data.Date, Notes: d.p.Kind === 'مُقرض' ? 'قرض البداية' : 'رأس مال البداية' }, user, {}));
  if (changeOpen) {
    updateRow_('Cashboxes', cb._row, { Opening_Balance: open });
    audit_(user, 'تعديل رصيد افتتاحي', 'Cashboxes', cb.ID, { Opening_Balance: cb.Opening_Balance }, { Opening_Balance: open });
  }
  setupMark_('cash');
  return { success: true, count: deps.length };
}

function openingStockList_() {
  try { const v = JSON.parse(settingValue_('Opening_Stock') || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; }
}

/** بضاعة كانت موجودة قبل أول عملية: تزوّد الرصيد ومتوسط التكلفة وتدخل رأس مال البداية */
function saveOpeningStock_(data, user) {
  if (readSheet_('Periods').length) throw new Error('اتقفلت فترة قبل كده، والبضاعة الموجودة اتحسبت في الإقفال. لو فيه فرق سجّله جرد');
  const wh = resolveWarehouse_(data.Warehouse_ID);
  const rows = (Array.isArray(data.rows) ? data.rows : [])
    .map(r => ({ m: findById_('Materials', r.Material_ID), qty: round_(num_(r.Qty)), cost: round_(num_(r.Cost), 4) }))
    .filter(r => r.qty);
  if (!rows.length) throw new Error('اكتب كمية صنف واحد على الأقل');
  rows.forEach(r => {
    if (!r.m) throw new Error('الصنف غير موجود');
    if (r.qty < 0) throw new Error('كمية ' + r.m.Name + ' لازم تكون بالموجب');
    if (r.cost < 0) throw new Error('تكلفة ' + r.m.Name + ' غير صالحة');
  });
  const list = openingStockList_(), items = [];
  let value = 0;
  rows.forEach(r => {
    const mat = findById_('Materials', r.m.ID);
    const avg = matCost_(mat);
    const cost = r.cost || avg;
    const base = Math.max(num_(mat.Stock), 0);
    updateRow_('Materials', mat._row, { Avg_Cost: round_((base * avg + r.qty * cost) / (base + r.qty), 6) });
    adjustStock_(mat.ID, wh.ID, r.qty);
    value += r.qty * cost;
    const it = { ID: newId_('OS'), Material_ID: mat.ID, Material_Name: mat.Name, Warehouse_ID: wh.ID, Qty: r.qty, Cost: cost, At: new Date().toISOString(), User: user.username };
    list.push(it); items.push(it);
  });
  saveSetting_('Opening_Stock', JSON.stringify(list));
  saveSetting_('Opening_Stock_Value', round_(num_(settingValue_('Opening_Stock_Value')) + value, 2));
  audit_(user, 'بضاعة أول المدة', 'Warehouses', wh.ID, null, { items: items.map(i => ({ Material_Name: i.Material_Name, Qty: i.Qty, Cost: i.Cost })), value: round_(value, 2) });
  setupMark_('stock');
  return { success: true };
}

function deleteOpeningStock_(data, user) {
  const list = openingStockList_();
  const i = list.findIndex(x => String(x.ID) === String(data.id));
  if (i < 0) throw new Error('السطر غير موجود');
  if (readSheet_('Periods').length) throw new Error('اتقفلت فترة بعد تسجيل البضاعة دي، لو فيه فرق سجّله جرد');
  const r = list[i], qty = num_(r.Qty), cost = num_(r.Cost);
  const mat = findById_('Materials', r.Material_ID);
  if (mat) {
    const available = stockQty_(mat.ID, r.Warehouse_ID);
    if (qty > available + 0.0001) throw new Error('مينفعش تتشال: الموجود من ' + mat.Name + ' في المخزن دلوقتي ' + available + ' بس (جزء منها اتباع أو اتنقل)');
    const stock = num_(mat.Stock), remaining = stock - qty;
    if (remaining > 0) updateRow_('Materials', mat._row, { Avg_Cost: round_(Math.max(stock * num_(mat.Avg_Cost) - qty * cost, 0) / remaining, 6) });
    adjustStock_(mat.ID, r.Warehouse_ID, -qty);
  }
  list.splice(i, 1);
  saveSetting_('Opening_Stock', JSON.stringify(list));
  saveSetting_('Opening_Stock_Value', round_(num_(settingValue_('Opening_Stock_Value')) - qty * cost, 2));
  audit_(user, 'حذف بضاعة أول المدة', 'Warehouses', r.Warehouse_ID, { Material_Name: r.Material_Name, Qty: qty, Cost: cost }, null);
  return { success: true };
}

/** الحسابات القديمة: الرصيد الافتتاحي للعملاء والموردين (موجب = عليه لنا) والعمال (موجب = له) */
function saveOpenings_(data, user) {
  const plan = [];
  [['Parties', data.parties], ['Workers', data.workers]].forEach(([sheet, rows]) => {
    (Array.isArray(rows) ? rows : []).forEach(r => {
      const rec = findById_(sheet, r.ID);
      if (!rec) throw new Error('الحساب غير موجود');
      const v = round_(num_(r.Opening_Balance), 2);
      if (Math.abs(num_(rec.Opening_Balance) - v) > 0.001) plan.push({ sheet, rec, v });
    });
  });
  if (!plan.length && !data.confirm) throw new Error('مفيش تغيير');
  plan.forEach(x => {
    updateRow_(x.sheet, x.rec._row, { Opening_Balance: x.v });
    audit_(user, 'تعديل رصيد افتتاحي', x.sheet, x.rec.ID, { Opening_Balance: x.rec.Opening_Balance }, { Opening_Balance: x.v });
  });
  setupMark_('debts');
  return { success: true, count: plan.length };
}

function savePartyTransfer_(data, user) {
  const from = clean_(data.From_Party), to = clean_(data.To_Party);
  const amount = round_(num_(data.Amount), 2);
  if (!from || !to) throw new Error('اختر الحسابين');
  if (from === to) throw new Error('اختر حسابين مختلفين');
  if (amount <= 0) throw new Error('أدخل المبلغ');
  return upsert_('PartyTransfers', data, { Date: dateOf_(data.Date), From_Party: from, To_Party: to, Amount: amount, Notes: clean_(data.Notes) }, 'PT', user);
}

function saveCashTransfer_(data, user) {
  const from = clean_(data.From_Cashbox), to = clean_(data.To_Cashbox);
  const amount = round_(num_(data.Amount), 2);
  if (!from || !to || from === to) throw new Error('اختر خزنتين مختلفتين');
  if (!findById_('Cashboxes', from) || !findById_('Cashboxes', to)) throw new Error('الخزنة غير موجودة');
  if (amount <= 0) throw new Error('أدخل المبلغ');
  bookGuard_(cbBook_(from), cbBook_(to), 'تحوّل فلوس');
  checkMoney_(user, { Cashbox_ID: from, Advance_Holder: '' });
  return upsert_('CashTransfers', data, { Date: dateOf_(data.Date), From_Cashbox: from, To_Cashbox: to, Amount: amount, Notes: clean_(data.Notes) }, 'CT', user);
}

function saveAdvance_(data, user) {
  const holder = clean_(data.Holder);
  const amount = round_(num_(data.Amount), 2);
  if (!holder) throw new Error('أدخل اسم المحاسب / المستلم');
  if (amount <= 0) throw new Error('أدخل المبلغ');
  const type = data.Type === 'رد' ? 'رد' : 'صرف';
  const cbId = clean_(data.Cashbox_ID) || generalCashboxId_();
  if (!findById_('Cashboxes', cbId)) throw new Error('الخزنة غير موجودة');
  if (user.role !== 'admin' && holder !== user.username) checkMoney_(user, { Cashbox_ID: cbId, Advance_Holder: '' });
  return upsert_('Advances', data, { Date: dateOf_(data.Date), Holder: holder, Type: type, Cashbox_ID: cbId, Amount: amount, Notes: clean_(data.Notes) }, 'ADV', user);
}

/* ====================== العمال والرواتب والحضور ====================== */

function saveWorker_(data) {
  const name = clean_(data.Name);
  if (!name) throw new Error('أدخل اسم العامل');
  const all = readSheet_('Workers');
  const existing = data.ID ? all.find(w => w.ID === data.ID) : null;
  if (all.some(w => clean_(w.Name) === name && (!existing || w.ID !== existing.ID))) throw new Error('يوجد عامل بنفس الاسم');
  const obj = {
    Name: name, Job: clean_(data.Job), Warehouse_ID: clean_(data.Warehouse_ID), Phone: clean_(data.Phone),
    Pay_Type: ['يومي', 'أسبوعي'].indexOf(data.Pay_Type) >= 0 ? data.Pay_Type : 'شهري', Rate: num_(data.Rate),
    Active: data.Active === false || data.Active === 'لا' ? 'لا' : 'نعم', Notes: clean_(data.Notes)
  };
  if (existing) {
    updateRow_('Workers', existing._row, obj);
    return { success: true, id: existing.ID };
  }
  obj.ID = newId_('W');
  obj.Opening_Balance = num_(data.Opening_Balance);
  obj.Created_At = new Date();
  appendObj_('Workers', obj);
  return { success: true, id: obj.ID };
}

function deleteWorker_(data, user) {
  if (readSheet_('WorkerTx').some(t => String(t.Worker_ID) === String(data.id))) throw new Error('لا يمكن حذف عامل له حركات، يمكنك إيقافه بدلاً من ذلك');
  return deleteById_('Workers', data.id, user);
}

function saveWorkerTx_(data, user) {
  const worker = findById_('Workers', data.Worker_ID);
  if (!worker) throw new Error('اختر العامل');
  if (worker.Warehouse_ID) checkWh_(user, worker.Warehouse_ID);
  const type = ['سلفة', 'حافز', 'خصم', 'راتب'].indexOf(data.Type) >= 0 ? data.Type : '';
  if (!type) throw new Error('نوع الحركة غير صالح');
  const obj = {
    Date: dateOf_(data.Date), Worker_ID: worker.ID, Type: type, Period: clean_(data.Period),
    Days: '', Gross: '', Amount: round_(num_(data.Amount), 2), Cashbox_ID: '', Advance_Holder: '',
    Warehouse_ID: clean_(worker.Warehouse_ID), Notes: clean_(data.Notes)
  };
  if (type === 'راتب') {
    obj.Days = data.Days !== '' && data.Days !== undefined && data.Days !== null ? num_(data.Days) : '';
    obj.Gross = round_(num_(data.Gross), 2);
    if (obj.Gross < 0 || obj.Amount < 0) throw new Error('المبالغ غير صالحة');
    if (!obj.Period) throw new Error('حدد فترة الراتب (الشهر أو الأسبوع)');
  } else if (obj.Amount <= 0) {
    throw new Error('أدخل المبلغ');
  }
  if (type === 'سلفة' || type === 'راتب') {
    const money = resolveMoney_(data, null, true);
    checkMoney_(user, money);
    obj.Cashbox_ID = money.Cashbox_ID;
    obj.Advance_Holder = money.Advance_Holder;
  }
  return upsert_('WorkerTx', data, obj, 'WT', user);
}

function payPayroll_(data, user) {
  const items = Array.isArray(data.items) ? data.items : [];
  if (!items.length) throw new Error('لا يوجد عمال محددين');
  const period = clean_(data.Period);
  if (!period) throw new Error('حدد فترة الرواتب');
  const workers = readSheet_('Workers');
  const money = resolveMoney_(data, null, true);
  const date = dateOf_(data.Date);
  items.forEach(it => {
    const w = workers.find(x => String(x.ID) === String(it.Worker_ID));
    if (!w) throw new Error('عامل غير موجود');
    if (num_(it.Gross) < 0 || num_(it.Amount) < 0) throw new Error('مبالغ غير صالحة للعامل ' + w.Name);
  });
  items.forEach(it => {
    const w = workers.find(x => String(x.ID) === String(it.Worker_ID));
    appendObj_('WorkerTx', {
      ID: newId_('WT'), Date: date, Worker_ID: w.ID, Type: 'راتب', Period: period,
      Days: w.Pay_Type !== 'شهري' && it.Days !== '' && it.Days !== undefined ? num_(it.Days) : '', Gross: round_(num_(it.Gross), 2), Amount: round_(num_(it.Amount), 2),
      Cashbox_ID: money.Cashbox_ID, Advance_Holder: money.Advance_Holder, Warehouse_ID: clean_(w.Warehouse_ID),
      Notes: clean_(it.Notes || data.Notes), User: user.username
    });
  });
  return { success: true, count: items.length };
}

/** تسجيل حضور يوم: { Day: 'yyyy-mm-dd', items: [{Worker_ID, Status}] } */
function saveAttendance_(data, user) {
  const day = clean_(data.Day);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error('حدد اليوم');
  const items = Array.isArray(data.items) ? data.items : [];
  const date = dayOf_(day);
  const sameDay = d => { const x = new Date(d); return x.getFullYear() === date.getFullYear() && x.getMonth() === date.getMonth() && x.getDate() === date.getDate(); };
  items.forEach(it => {
    const w = findById_('Workers', it.Worker_ID);
    if (!w) throw new Error('عامل غير موجود');
    if (w.Warehouse_ID) checkWh_(user, w.Warehouse_ID);
    const status = STATUS_DAYS[it.Status] !== undefined ? it.Status : '';
    const existing = readSheet_('Attendance').find(a => String(a.Worker_ID) === String(w.ID) && sameDay(a.Date));
    if (!status) { if (existing) deleteRow_('Attendance', existing._row); return; }
    if (existing) updateRow_('Attendance', existing._row, { Status: status, User: user.username });
    else appendObj_('Attendance', { ID: newId_('AT'), Date: date, Worker_ID: w.ID, Status: status, User: user.username });
  });
  return { success: true };
}

/* ====================== العملاء والموردين ====================== */

function ensureParty_(name, kind) {
  if (name === 'مورد نقدي' || name === 'عميل نقدي') return;
  if (!readSheet_('Parties').some(p => clean_(p.Name) === name)) {
    appendObj_('Parties', { ID: newId_('C'), Name: name, Phone: '', Kind: kind, Notes: '', Created_At: new Date() });
  }
}

function saveParty_(data, user) {
  const name = clean_(data.Name);
  if (!name) throw new Error('أدخل الاسم');
  const all = readSheet_('Parties');
  const existing = data.ID ? all.find(p => p.ID === data.ID) : null;
  if (all.some(p => clean_(p.Name) === name && (!existing || p.ID !== existing.ID))) throw new Error('الاسم موجود بالفعل');
  const obj = { Name: name, Phone: clean_(data.Phone), Kind: clean_(data.Kind) || 'عميل', Notes: clean_(data.Notes) };
  // الرصيد الافتتاحي (موجب = عليه لنا ، سالب = له علينا): المدير بس
  if (user && user.role === 'admin' && data.Opening_Balance !== undefined && data.Opening_Balance !== null) {
    obj.Opening_Balance = round_(num_(data.Opening_Balance), 2);
    if (existing && num_(existing.Opening_Balance) !== obj.Opening_Balance) audit_(user, 'تعديل رصيد افتتاحي', 'Parties', existing.ID, { Opening_Balance: existing.Opening_Balance }, { Opening_Balance: obj.Opening_Balance });
  }
  if (data.Tax_No !== undefined) obj.Tax_No = clean_(data.Tax_No);
  if (user && user.role === 'admin' && data.Credit_Limit !== undefined) obj.Credit_Limit = data.Credit_Limit === '' || data.Credit_Limit === null ? '' : round_(Math.max(num_(data.Credit_Limit), 0), 2);
  if (existing) {
    if (clean_(existing.Name) !== name) {
      renameColumnValue_(['Transactions', 'Holds', 'Payments', 'Expenses', 'WriteOffs', 'AssetTx', 'Cheques', 'Taxes'], 'Party', clean_(existing.Name), name);
      renameColumnValue_(['Vehicles'], 'Owner_Party', clean_(existing.Name), name);
      renameColumnValue_(['PartyTransfers'], 'From_Party', clean_(existing.Name), name);
      renameColumnValue_(['PartyTransfers'], 'To_Party', clean_(existing.Name), name);
    }
    updateRow_('Parties', existing._row, obj);
    return { success: true, id: existing.ID };
  }
  obj.ID = newId_('C');
  obj.Created_At = new Date();
  appendObj_('Parties', obj);
  return { success: true, id: obj.ID };
}

/* ====================== العربيات ====================== */
function saveVehicle_(data, user) {
  const name = clean_(data.Name);
  if (!name) throw new Error('اكتب اسم العربية (مثلاً: النقل الكبير أو عربية الحاج محمود)');
  const owner = data.Owner === 'خارجي' ? 'خارجي' : 'شركة';
  const all = readSheet_('Vehicles');
  const existing = data.ID ? all.find(v => v.ID === data.ID) : null;
  if (all.some(v => clean_(v.Name) === name && (!existing || v.ID !== existing.ID))) throw new Error('فيه عربية بنفس الاسم');
  const obj = { Name: name, Plate: clean_(data.Plate), Owner: owner, Owner_Party: owner === 'خارجي' ? clean_(data.Owner_Party) : '', Driver: clean_(data.Driver), Active: data.Active === false || data.Active === 'لا' ? 'لا' : 'نعم', Notes: clean_(data.Notes) };
  if (obj.Owner_Party) ensureParty_(obj.Owner_Party, 'مورد');
  if (existing) { updateRow_('Vehicles', existing._row, obj); return { success: true, id: existing.ID }; }
  obj.ID = newId_('VH'); obj.Created_At = new Date();
  appendObj_('Vehicles', obj);
  return { success: true, id: obj.ID };
}
function deleteVehicle_(id, user) {
  const v = findById_('Vehicles', id);
  if (!v) throw new Error('العربية غير موجودة');
  if (readSheet_('Transactions').concat(readSheet_('Holds')).some(t => String(t.Vehicle_ID) === String(id)) || readSheet_('Expenses').some(e => String(e.Vehicle_ID) === String(id))) throw new Error('العربية دي عليها نقلات أو مصاريف — وقّفها بدل ما تحذفها');
  audit_(user, 'حذف', 'Vehicles', id, v, null);
  deleteRow_('Vehicles', v._row);
  return { success: true };
}

/* ====================== الشيكات ====================== */
function saveCheque_(data, user) {
  const party = clean_(data.Party), amount = round_(num_(data.Amount), 2);
  const dir = data.Direction === 'صادر' ? 'صادر' : 'وارد';
  if (!party) throw new Error(dir === 'وارد' ? 'اكتب اسم العميل اللي أدى الشيك' : 'اكتب اسم المورد اللي هياخد الشيك');
  if (!(amount > 0)) throw new Error('اكتب مبلغ الشيك');
  if (!clean_(data.Due_Date)) throw new Error('اكتب تاريخ استحقاق الشيك');
  const existing = data.ID ? findById_('Cheques', data.ID) : null;
  if (data.ID && !existing) throw new Error('الشيك غير موجود');
  if (existing && existing.Status !== 'معلق') throw new Error('الشيك ده اتصرف أو اترجع — رجّعه معلق الأول عشان تعدله');
  const obj = { Date: dateOf_(data.Date), Direction: dir, Party: party, Amount: amount, Number: clean_(data.Number), Bank: clean_(data.Bank), Due_Date: dayKey_(data.Due_Date),
    Status: 'معلق', Settle_Date: '', Cashbox_ID: clean_(data.Cashbox_ID), Notes: clean_(data.Notes) };
  if (!findById_('Parties', party, 'Name')) appendObj_('Parties', { ID: newId_('C'), Name: party, Kind: dir === 'وارد' ? 'عميل' : 'مورد', Created_At: new Date() });
  if (existing) {
    audit_(user, 'تعديل', 'Cheques', existing.ID, existing, obj);
    obj.Edited_By = user.username; obj.Edited_At = new Date();
    updateRow_('Cheques', existing._row, obj);
    return { success: true, id: existing.ID };
  }
  stamp_(obj, {}, 'CHQ', user);
  appendObj_('Cheques', obj);
  return { success: true, id: obj.ID };
}
/** اتصرف: الفلوس دخلت/خرجت من الخزنة ، مرتجع: رجع على الطرف ، معلق: رجوع للحالة الأولى */
function setChequeStatus_(data, user) {
  const c = findById_('Cheques', data.id);
  if (!c) throw new Error('الشيك غير موجود');
  const st = clean_(data.Status);
  if (['معلق', 'اتصرف', 'مرتجع'].indexOf(st) < 0) throw new Error('حالة غير صالحة');
  const obj = { Status: st, Settle_Date: st === 'معلق' ? '' : dateOf_(data.Settle_Date), Cashbox_ID: st === 'اتصرف' ? (clean_(data.Cashbox_ID) || clean_(c.Cashbox_ID) || generalCashboxId_()) : clean_(c.Cashbox_ID) };
  if (st === 'اتصرف' && !findById_('Cashboxes', obj.Cashbox_ID)) throw new Error('اختار الخزنة');
  if (obj.Settle_Date && dayKey_(obj.Settle_Date) < dayKey_(c.Date)) throw new Error('تاريخ الصرف قبل تاريخ استلام الشيك');
  audit_(user, 'تعديل', 'Cheques', c.ID, { Status: c.Status }, { Status: st });
  updateRow_('Cheques', c._row, obj);
  return { success: true };
}

function renameColumnValue_(sheetNames, column, oldVal, newVal) {
  sheetNames.forEach(name => {
    const sh = sheet_(name);
    const col = headers_(name).indexOf(column) + 1;
    const last = sh.getLastRow();
    if (col < 1 || last < 2) return;
    const range = sh.getRange(2, col, last - 1, 1);
    range.setValues(range.getValues().map(r => [clean_(r[0]) === oldVal ? newVal : r[0]]));
    invalidate_(name);
  });
}

/* ====================== النسخ الاحتياطي ====================== */

function exportAll_() {
  const sheets = {};
  Object.keys(SHEETS).forEach(name => {
    if (name === 'Requests') return;
    const values = sheet_(name).getDataRange().getValues();
    const headers = values[0] || SHEETS[name];
    const rows = values.slice(1)
      .filter(r => !r.every(v => v === '' || v === null))
      .map(r => r.map(v => v instanceof Date ? v.toISOString() : v));
    sheets[name] = { headers: headers, rows: rows };
  });
  return { success: true, backup: { app: 'scrap-warehouse', schema: SCHEMA_VERSION, exported_at: new Date().toISOString(), sheets: sheets } };
}

function settingValue_(key) {
  const s = readSheet_('Settings').find(x => x.Key === key);
  return s ? s.Value : '';
}

/* ====================== المخزن الخاص: حساباته منفصلة عن حسابات الشركة ======================
 * Settings.Private_WH = [أرقام المخازن الخاصة]. الفصل نفسه بيحصل في عرض البيانات (js/books.js)،
 * وهنا: تحويل/إلغاء بكود تأكيد لصاحب الشركة، ومفيش نقل بضاعة أو تحويل فلوس بين حسابات مختلفة */
function whSet_(key) {
  try { const a = JSON.parse(settingValue_(key) || '[]'); return Array.isArray(a) ? a.map(String) : []; } catch (e) { return []; }
}
function privateWhs_() { return whSet_('Private_WH'); }
function whBook_(w) { w = clean_(w); return w && privateWhs_().indexOf(w) >= 0 ? w : ''; }
function cbBook_(cb) {
  cb = clean_(cb); if (!cb) return '';
  const c = findById_('Cashboxes', cb);
  let w = c ? clean_(c.Warehouse_ID) : '';
  if (!w) { const h = readSheet_('Warehouses').filter(x => clean_(x.Cashbox_ID) === cb)[0]; w = h ? clean_(h.ID) : ''; }
  return whBook_(w);
}
function bookGuard_(a, b, what) {
  if (a === b) return;
  throw new Error('مينفعش ' + what + ' بين مخزن خاص وحسابات تانية — كل مخزن خاص حساباته لوحده');
}
function setPrivateWh_(data, user) {
  const id = clean_(data.id), wh = findById_('Warehouses', id);
  if (!wh) throw new Error('المخزن مش موجود');
  const on = data.on === true || data.on === 'نعم';
  checkCode_('private', data.code, user);
  const list = privateWhs_().filter(x => x !== id);
  if (on) {
    const closed = whSet_('Closed_WH');
    const left = readSheet_('Warehouses').filter(w => clean_(w.ID) !== id && list.indexOf(clean_(w.ID)) < 0 && closed.indexOf(clean_(w.ID)) < 0);
    if (!left.length) throw new Error('لازم يفضل للشركة مخزن واحد على الأقل مش خاص');
    list.push(id);
  }
  saveSetting_('Private_WH', JSON.stringify(list));
  audit_(user, on ? 'مخزن خاص' : 'دمج مخزن خاص', 'Warehouses', id, null, { Name: wh.Name, Private: on });
  return { success: true };
}

/** إنهاء عمل مخزن: لازم يكون اتسوّى (مفيهوش بضاعة)، وبعدها بيختفي من البرنامج واسمه بس في المخازن */
function setClosedWh_(data, user) {
  const id = clean_(data.id), wh = findById_('Warehouses', id);
  if (!wh) throw new Error('المخزن مش موجود');
  const on = data.on === true || data.on === 'نعم';
  checkCode_('private', data.code, user);
  const list = whSet_('Closed_WH').filter(x => x !== id);
  if (on) {
    const left = readSheet_('Stock').filter(s => clean_(s.Warehouse_ID) === id && Math.abs(num_(s.Qty)) > 0.0001);
    if (left.length) throw new Error('لسه فيه بضاعة في ' + wh.Name + ' — سوّيها الأول');
    if (readSheet_('Holds').some(h => h.Status === 'معلق' && clean_(h.Warehouse_ID) === id)) throw new Error('فيه فواتير تحت المعاينة في ' + wh.Name + ' — اعتمدها أو رجّعها الأول');
    const priv = privateWhs_();
    const open = readSheet_('Warehouses').filter(w => clean_(w.ID) !== id && list.indexOf(clean_(w.ID)) < 0 && priv.indexOf(clean_(w.ID)) < 0);
    if (!open.length) throw new Error('لازم يفضل للشركة مخزن واحد على الأقل شغال');
    list.push(id);
  }
  saveSetting_('Closed_WH', JSON.stringify(list));
  audit_(user, on ? 'إنهاء مخزن' : 'رجوع مخزن', 'Warehouses', id, null, { Name: wh.Name, Closed: on });
  return { success: true };
}

function requestCode_(data, user) {
  const purpose = ['restore', 'private'].indexOf(data.purpose) >= 0 ? data.purpose : 'close';
  const code = String(Math.floor(100000 + Math.random() * 900000));
  HOST.props.set('CONFIRM_CODE', JSON.stringify({ code: code, purpose: purpose, user: user.username, exp: Date.now() + 5 * 60 * 1000, tries: 0 }));
  return { success: true, code: code };
}

function checkCode_(purpose, code, user) {
  const props = HOST.props;
  const raw = props.get('CONFIRM_CODE');
  if (!raw) throw new Error('اطلب رقم تأكيد جديد');
  const c = JSON.parse(raw);
  if (c.purpose !== purpose || c.user !== user.username || Date.now() > c.exp) {
    props.del('CONFIRM_CODE');
    throw new Error('رقم التأكيد منتهي، اطلب رقماً جديداً');
  }
  if (clean_(code) !== c.code) {
    c.tries = (c.tries || 0) + 1;
    if (c.tries >= 3) { props.del('CONFIRM_CODE'); throw new Error('رقم التأكيد خطأ 3 مرات، اطلب رقماً جديداً'); }
    props.set('CONFIRM_CODE', JSON.stringify(c));
    throw new Error('رقم التأكيد غير صحيح');
  }
  props.del('CONFIRM_CODE');
}

function restoreAll_(data, user) {
  checkCode_('restore', data.code, user);
  const backup = data.backup;
  if (!backup || backup.app !== 'scrap-warehouse' || !backup.sheets) throw new Error('ملف النسخة غير صالح');
  if (!backup.sheets.Users || !(backup.sheets.Users.rows || []).length) throw new Error('النسخة لا تحتوي على مستخدمين');
  const ss = HOST.db;
  Object.keys(SHEETS).forEach(name => {
    if (name === 'Requests') return;
    const part = backup.sheets[name];
    let sh = ss.getSheetByName(name);
    if (!sh) sh = ss.insertSheet(name);
    sh.clearContents();
    const headers = part && part.headers && part.headers.length ? part.headers : SHEETS[name];
    const rows = part && Array.isArray(part.rows) ? part.rows : [];
    sh.getRange(1, 1, 1, headers.length).setValues([headers]);
    if (rows.length) {
      sh.getRange(2, 1, rows.length, headers.length).setValues(rows.map(r => headers.map((h, j) => cell_(h, r[j]))));
    }
  });
  resetCache_();
  HOST.props.del('SCHEMA_VERSION');
  setup_();
  audit_(user, 'استرجاع نسخة', 'الكل', '', null, { exported_at: backup.exported_at });
  return { success: true, exported_at: backup.exported_at };
}

/* ====================== الشركاء والقروض ====================== */
/* رصيد الشريك/المُقرض: موجب = له على الشركة ، سالب = عليه للشركة */

function savePartner_(data) {
  const name = clean_(data.Name);
  if (!name) throw new Error('أدخل الاسم');
  const kind = data.Kind === 'مُقرض' ? 'مُقرض' : 'شريك';
  const share = kind === 'شريك' ? round_(num_(data.Share), 4) : 0;
  if (share < 0 || share > 100) throw new Error('النسبة يجب أن تكون بين 0 و 100');
  const all = readSheet_('Partners');
  const existing = data.ID ? all.find(p => p.ID === data.ID) : null;
  if (all.some(p => clean_(p.Name) === name && (!existing || p.ID !== existing.ID))) throw new Error('الاسم موجود بالفعل');
  const total = all.filter(p => p.Kind === 'شريك' && (!existing || p.ID !== existing.ID)).reduce((s, p) => s + num_(p.Share), 0) + share;
  if (total > 100.0001) throw new Error('مجموع نسب الشركاء أكبر من 100%');
  const obj = { Name: name, Kind: kind, Share: share, Phone: clean_(data.Phone), Opening_Balance: round_(num_(data.Opening_Balance), 2), Notes: clean_(data.Notes) };
  if (existing) {
    if (existing.Kind !== kind && partnerUsed_(existing.ID)) throw new Error('لا يمكن تغيير النوع بعد تسجيل حركات');
    updateRow_('Partners', existing._row, obj);
    return { success: true, id: existing.ID };
  }
  obj.ID = newId_('PRT');
  obj.Created_At = new Date();
  appendObj_('Partners', obj);
  return { success: true, id: obj.ID };
}

function partnerUsed_(id) {
  return ['Transactions', 'Payments', 'Expenses', 'PartnerTx'].some(n => readSheet_(n).some(r => String(r.Partner_ID) === String(id)));
}

function deletePartner_(data, user) {
  const p = findById_('Partners', data.id);
  if (!p) throw new Error('غير موجود');
  if (partnerUsed_(p.ID) || Math.abs(num_(p.Opening_Balance)) > 0.001) throw new Error('لا يمكن الحذف: توجد حركات أو رصيد مسجل');
  return deleteById_('Partners', p.ID, user);
}

function savePartnerTx_(data, user) {
  if (data.ID) {
    const old = findById_('PartnerTx', data.ID);
    if (old && old.Type === 'أرباح') throw new Error('توزيع الأرباح لا يُعدّل، احذفه وأعد التوزيع');
    return editWithRollback_('PartnerTx', data, user, removePartnerTx_, createPartnerTx_, partnerTxInput_);
  }
  return createPartnerTx_(data, user, {});
}

function partnerTxInput_(r) {
  return { Partner_ID: r.Partner_ID, Type: r.Type, Amount: r.Amount, Cashbox_ID: r.Cashbox_ID, Material_ID: r.Material_ID, Qty: r.Qty, Warehouse_ID: r.Warehouse_ID, Date: r.Date, Notes: r.Notes };
}

function createPartnerTx_(data, user, opts) {
  const p = findById_('Partners', data.Partner_ID);
  if (!p) throw new Error('اختر الشريك / المُقرض');
  const type = ['إيداع', 'سحب', 'بضاعة'].indexOf(data.Type) >= 0 ? data.Type : '';
  if (!type) throw new Error('نوع الحركة غير صالح');
  if (type === 'بضاعة' && p.Kind !== 'شريك') throw new Error('سحب البضاعة للشركاء فقط');
  const amount = round_(num_(data.Amount), 2);
  const obj = { Date: dateOf_(data.Date), Partner_ID: p.ID, Type: type, Amount: amount, Cashbox_ID: '', Material_ID: '', Material_Name: '', Qty: '', Warehouse_ID: '', Cost_Value: '', Notes: clean_(data.Notes) };
  if (type === 'بضاعة') {
    const mat = findById_('Materials', data.Material_ID);
    if (!mat) throw new Error('اختر الصنف');
    const wh = resolveWarehouse_(data.Warehouse_ID);
    const qty = round_(num_(data.Qty));
    if (qty <= 0) throw new Error('أدخل الكمية');
    if (amount < 0) throw new Error('أدخل قيمة البضاعة');
    const available = stockQty_(mat.ID, wh.ID);
    if (qty > available + 0.0001) throw new Error('المتاح من ' + mat.Name + ' في ' + wh.Name + ' هو ' + available + ' ' + mat.Unit + ' فقط');
    const avg = matCost_(mat);
    adjustStock_(mat.ID, wh.ID, -qty);
    Object.assign(obj, { Material_ID: mat.ID, Material_Name: mat.Name, Qty: qty, Warehouse_ID: wh.ID, Cost_Value: round_(qty * avg, 2) });
  } else {
    if (amount <= 0) throw new Error('أدخل المبلغ');
    const cbId = clean_(data.Cashbox_ID) || generalCashboxId_();
    if (!findById_('Cashboxes', cbId)) throw new Error('الخزنة غير موجودة');
    obj.Cashbox_ID = cbId;
  }
  stamp_(obj, opts, 'PTX', user);
  appendObj_('PartnerTx', obj);
  return { success: true, id: obj.ID };
}

function removePartnerTx_(r) {
  if (r.Type === 'بضاعة') adjustStock_(r.Material_ID, r.Warehouse_ID, num_(r.Qty));
  deleteRow_('PartnerTx', findById_('PartnerTx', r.ID)._row);
}

function deletePartnerTx_(id, user) {
  const r = findById_('PartnerTx', id);
  if (!r) throw new Error('الحركة غير موجودة');
  if (r.Type === 'أرباح') {
    const all = readSheet_('PartnerTx').filter(x => x.Type === 'أرباح');
    const rows = all.filter(x => String(x.Batch_ID) === String(r.Batch_ID));
    // التوزيعات متتالية: لو اتمسح توزيع في النص الفترة بتاعته متتوزعش تاني
    if (all.some(x => String(x.Batch_ID) !== String(r.Batch_ID) && dayKey_(x.Period_To) > dayKey_(r.Period_To))) throw new Error('امسح التوزيعات اللي بعده الأول (آخر توزيع بس اللي يتمسح)');
    audit_(user, 'حذف', 'PartnerTx', r.Batch_ID, rows, null);
    rows.slice().reverse().forEach(x => deleteRow_('PartnerTx', findById_('PartnerTx', x.ID)._row));
    saveSetting_('Profit_Distributed_To', lastDistribution_());
    return { success: true };
  }
  audit_(user, 'حذف', 'PartnerTx', r.ID, r, null);
  removePartnerTx_(r);
  return { success: true };
}

/** آخر يوم تم توزيع أرباحه (من التوزيعات الحالية أو من فترات مقفلة) */
function lastDistribution_() {
  let last = dayKey_(settingValue_('Profit_Closed_To'));
  readSheet_('PartnerTx').filter(x => x.Type === 'أرباح').forEach(x => { const k = dayKey_(x.Period_To); if (k > last) last = k; });
  return last;
}

/** توزيع صافي ربح فترة على الشركاء حسب نسبهم */
function distributeProfit_(data, user) {
  const from = dayKey_(data.From), to = dayKey_(data.To);
  if (!from || !to || from > to) throw new Error('حدد الفترة');
  const last = lastDistribution_();
  if (last && from <= last) throw new Error('تم توزيع أرباح حتى ' + last + '، ابدأ من اليوم التالي');
  const profit = round_(num_(data.Profit), 2);
  if (!profit) throw new Error('لا يوجد ربح أو خسارة للتوزيع');
  const partners = readSheet_('Partners').filter(p => p.Kind === 'شريك' && num_(p.Share) > 0);
  if (!partners.length) throw new Error('حدد نسب الشركاء أولاً');
  const batch = newId_('DIST');
  const date = dayOf_(to);
  partners.forEach((p, i) => {
    appendObj_('PartnerTx', { ID: batch + '-' + (i + 1), Batch_ID: batch, Date: date, Partner_ID: p.ID, Type: 'أرباح', Amount: round_(profit * num_(p.Share) / 100, 2),
      Period_From: dayOf_(from), Period_To: dayOf_(to), Notes: clean_(data.Notes) || ('صافي ربح ' + from + ' إلى ' + to + ' = ' + profit + ' × ' + num_(p.Share) + '%'), User: user.username });
  });
  saveSetting_('Profit_Distributed_To', to);
  audit_(user, 'توزيع أرباح', 'PartnerTx', batch, null, { from: from, to: to, profit: profit });
  return { success: true, id: batch };
}

/* ====================== إقفال الفترة ====================== */

function closePeriod_(data, user) {
  checkCode_('close', data.code, user);
  const cutoff = new Date(data.cutoff);
  if (isNaN(cutoff)) throw new Error('تاريخ الإقفال غير صالح');
  const isOld = r => { const d = r.Date ? new Date(r.Date) : null; return !d || isNaN(d) || d <= cutoff; };

  const held = readSheet_('Holds').filter(h => h.Status === 'معلق' && isOld(h));
  if (held.length) throw new Error('فيه فواتير تحت المعاينة لحد التاريخ ده (' + held[0].Party + ') — اعتمدها أو رجّعها الأول');
  const all = {};
  PERIOD_SHEETS.forEach(n => { all[n] = readSheet_(n).slice(); });
  const old = {};
  // الاستخلاص اللي لسه ما اتصفاش يفضل (محتاجينه في التصفية الجاية)
  // وما يتشالش استخلاص إلا مع تصفيته (عشان حذف آخر تصفية يرجّعه)
  const oldSettle = {};
  all.Settlements.filter(isOld).forEach(r => { oldSettle[r.ID] = true; });
  PERIOD_SHEETS.forEach(n => { old[n] = all[n].filter(r => isOld(r) && (n !== 'Extracts' || !!oldSettle[clean_(r.Settle_ID)])); });
  const oldExtractAll = all.Extracts.filter(isOld);
  const total = PERIOD_SHEETS.reduce((s, n) => s + old[n].length, 0);
  if (!total) throw new Error('لا توجد عمليات حتى هذا التاريخ');

  const general = generalCashboxId_();
  const cbOf = r => clean_(r.Advance_Holder) || clean_(r.Partner_ID) ? '' : (clean_(r.Cashbox_ID) || general);
  const cbD = {}, partyD = {}, holderD = {}, workerD = {}, partnerD = {};
  const add = (m, k, v) => { k = clean_(k); if (!k || !v) return; m[k] = (m[k] || 0) + v; };
  // صرف: من الخزنة أو العهدة أو من جيب الشريك (يصبح له على الشركة)
  const out = (r, amount) => { if (clean_(r.Partner_ID)) add(partnerD, r.Partner_ID, amount); else if (clean_(r.Advance_Holder)) add(holderD, r.Advance_Holder, -amount); else add(cbD, cbOf(r), -amount); };
  // قبض: في الخزنة أو استلمه الشريك لحسابه (يصبح عليه للشركة)
  const inn = (r, amount) => { if (clean_(r.Partner_ID)) add(partnerD, r.Partner_ID, -amount); else add(cbD, cbOf(r), amount); };

  const materials = {};
  readSheet_('Materials').forEach(m => { materials[m.ID] = m; });
  const S = {
    sales: { count: 0, invoices: 0, total: 0, paid: 0, cost: 0, profit: 0 },
    purchases: { count: 0, invoices: 0, total: 0, paid: 0 },
    payments: { receiptsCount: 0, receipts: 0, paymentsCount: 0, payments: 0 },
    expenses: { count: 0, total: 0, byCategory: {} },
    salaries: { count: 0, cost: 0, paid: 0, loans: 0 },
    waste: { count: 0, value: 0 },
    transfers: { count: 0, total: 0 },
    advances: { issued: 0, returned: 0 },
    sorting: { count: 0, inputQty: 0, inputCost: 0, outputValue: 0, wasteQty: 0, gain: 0 },
    partners: { deposits: 0, withdrawals: 0, paidForCompany: 0, collected: 0, goodsValue: 0, goodsCost: 0, distributed: 0 },
    attendance: old.Attendance.length,
    byMaterial: {},
    records: {}
  };
  PERIOD_SHEETS.forEach(n => { S.records[n] = old[n].length; });
  const matRow = (id, name) => {
    const key = (materials[id] && materials[id].Name) || name || id;
    return S.byMaterial[key] || (S.byMaterial[key] = { buyQty: 0, buyValue: 0, sellQty: 0, sellValue: 0, wasteQty: 0, unit: materials[id] ? materials[id].Unit : '' });
  };
  let firstDate = null;
  const seen = d => { const x = new Date(d); if (!isNaN(x) && (!firstDate || x < firstDate)) firstDate = x; };
  const invSeen = {};

  old.Transactions.forEach(t => {
    seen(t.Date);
    const paid = num_(t.Paid), tot = num_(t.Total), due = tot - paid;
    const mr = matRow(t.Material_ID, t.Material_Name);
    const inv = String(t.Invoice_ID || t.ID);
    const firstLine = !invSeen[inv];
    invSeen[inv] = true;
    const ret = !!clean_(t.Return_Of);
    if (t.Type === 'بيع') {
      if (ret) out(t, -paid); else inn(t, paid);
      if (clean_(t.Partner_ID)) S.partners.collected += paid;
      add(partyD, t.Party, due);
      if (!ret) S.sales.count++;
      S.sales.total += tot; S.sales.paid += paid; S.sales.cost += num_(t.Cost_Total);
      if (firstLine && !ret) S.sales.invoices++;
      mr.sellQty += num_(t.Qty); mr.sellValue += tot;
    } else {
      out(t, paid);
      if (clean_(t.Partner_ID)) S.partners.paidForCompany += paid;
      add(partyD, t.Party, -due);
      if (!ret) S.purchases.count++; else S.waste.value += tot - num_(t.Cost_Total);
      S.purchases.total += tot; S.purchases.paid += paid;
      if (firstLine && !ret) S.purchases.invoices++;
      mr.buyQty += num_(t.Qty); mr.buyValue += tot;
    }
  });
  old.Payments.forEach(p => {
    seen(p.Date);
    const a = num_(p.Amount);
    if (clean_(p.Partner_ID)) { if (p.Type === 'قبض') S.partners.collected += a; else S.partners.paidForCompany += a; }
    if (p.Type === 'قبض') { inn(p, a); add(partyD, p.Party, -a); S.payments.receiptsCount++; S.payments.receipts += a; }
    else { out(p, a); add(partyD, p.Party, a); S.payments.paymentsCount++; S.payments.payments += a; }
  });
  (old.PartyTransfers || []).forEach(t => {
    seen(t.Date);
    const a = num_(t.Amount);
    add(partyD, t.From_Party, -a);
    add(partyD, t.To_Party, a);
  });
  old.Expenses.forEach(e => {
    seen(e.Date);
    const a = num_(e.Amount);
    // آجل على الناقل: يصبح له على الشركة بدل خروجه من الخزنة
    if (e.Credit === 'نعم') add(partyD, e.Party, -a); else out(e, a);
    if (clean_(e.Partner_ID) && e.Credit !== 'نعم') S.partners.paidForCompany += a;
    // نقل محمّل على تكلفة البضاعة: يظهر في تكلفة المبيعات وليس في المصروفات
    if (e.In_Cost === 'نعم') { S.expenses.inCost = (S.expenses.inCost || 0) + a; return; }
    const cat = clean_(e.Category) || 'غير مصنف';
    S.expenses.count++; S.expenses.total += a;
    S.expenses.byCategory[cat] = (S.expenses.byCategory[cat] || 0) + a;
  });
  old.Advances.forEach(a => {
    seen(a.Date);
    const amt = num_(a.Amount);
    const cb = clean_(a.Cashbox_ID) || general;
    if (a.Type === 'صرف') { add(cbD, cb, -amt); add(holderD, a.Holder, amt); S.advances.issued += amt; }
    else if (a.Type === 'رد') { add(cbD, cb, amt); add(holderD, a.Holder, -amt); S.advances.returned += amt; }
    else add(holderD, a.Holder, amt);
  });
  (old.CashCounts || []).forEach(c => {
    seen(c.Date);
    const a = num_(c.Amount) * (c.Type === 'زيادة' ? 1 : -1);
    add(cbD, clean_(c.Cashbox_ID) || general, a);
    S.adjustments = S.adjustments || { cash: 0, writeOffs: 0 };
    S.adjustments.cash += a;
  });
  (old.AssetTx || []).forEach(t => {
    seen(t.Date);
    const a = num_(t.Amount), buy = t.Type === 'شراء';
    if (t.Credit === 'نعم') add(partyD, t.Party, buy ? -a : a);
    else if (buy) { out(t, a); if (clean_(t.Partner_ID)) S.partners.paidForCompany += a; }
    else { inn(t, a); if (clean_(t.Partner_ID)) S.partners.collected += a; }
  });
  {
    // إهلاك الأصول وأرباح/خسائر بيعها من آخر إقفال لحد تاريخ الإقفال ده
    const cutKey = dayKey_(cutoff);
    let prev = '';
    readSheet_('Periods').forEach(p => { const k = dayKey_(p.Cutoff); if (k > prev) prev = k; });
    S.assets = { depreciation: 0, disposalGain: 0 };
    readSheet_('Assets').forEach(a => {
      S.assets.depreciation += assetAccum_(a, cutKey) - (prev ? assetAccum_(a, prev) : 0);
      const dd = a.Status === 'مباع' ? dayKey_(a.Disposal_Date) : '';
      if (dd && dd <= cutKey && (!prev || dd > prev)) S.assets.disposalGain += num_(a.Disposal_Price) - (num_(a.Cost) - assetAccum_(a, dd));
    });
  }
  (old.WriteOffs || []).forEach(w => {
    seen(w.Date);
    const a = num_(w.Amount), earned = w.Type === 'خصم مكتسب';
    add(partyD, w.Party, earned ? a : -a);
    S.adjustments = S.adjustments || { cash: 0, writeOffs: 0 };
    S.adjustments.writeOffs += earned ? a : -a;
  });
  old.CashTransfers.forEach(t => {
    seen(t.Date);
    const a = num_(t.Amount);
    add(cbD, t.From_Cashbox, -a); add(cbD, t.To_Cashbox, a);
    S.transfers.count++; S.transfers.total += a;
  });
  old.WorkerTx.forEach(w => {
    seen(w.Date);
    const a = num_(w.Amount);
    if (w.Type === 'سلفة') { out(w, a); add(workerD, w.Worker_ID, -a); S.salaries.loans += a; }
    else if (w.Type === 'حافز') { add(workerD, w.Worker_ID, a); S.salaries.cost += a; }
    else if (w.Type === 'خصم') { add(workerD, w.Worker_ID, -a); S.salaries.cost -= a; }
    else if (w.Type === 'راتب') { out(w, a); add(workerD, w.Worker_ID, num_(w.Gross) - a); S.salaries.cost += num_(w.Gross); S.salaries.paid += a; S.salaries.count++; }
  });
  old.StockMoves.forEach(m => {
    seen(m.Date);
    S.waste.value += num_(m.Cost_Value);
    if (num_(m.Waste_Qty)) { S.waste.count++; matRow(m.Material_ID, m.Material_Name).wasteQty += num_(m.Waste_Qty); }
  });
  const batches = {};
  old.Sorts.forEach(r => {
    seen(r.Date);
    batches[r.Batch_ID] = true;
    if (r.Role === 'خام') { S.sorting.inputQty += num_(r.Qty); S.sorting.inputCost += num_(r.Value); S.sorting.wasteQty += num_(r.Waste_Qty); }
    else S.sorting.outputValue += num_(r.Value);
  });
  S.sorting.count = Object.keys(batches).length;
  S.sorting.gain = S.sorting.outputValue - S.sorting.inputCost;
  const exBatches = {};
  oldExtractAll.forEach(r => { seen(r.Date); exBatches[r.Batch_ID] = true; S.sorting.extractValue = (S.sorting.extractValue || 0) + num_(r.Value); S.sorting.gain += num_(r.Gain); });
  S.sorting.extracts = Object.keys(exBatches).length;
  old.Settlements.forEach(r => { seen(r.Date); S.sorting.settlements = (S.sorting.settlements || 0) + 1; S.sorting.settledQty = (S.sorting.settledQty || 0) + num_(r.Qty); S.sorting.gain += num_(r.Gain); });
  let distTo = dayKey_(settingValue_('Profit_Closed_To'));
  old.PartnerTx.forEach(r => {
    seen(r.Date);
    const a = num_(r.Amount);
    const cb = clean_(r.Cashbox_ID) || general;
    if (r.Type === 'إيداع') { add(cbD, cb, a); add(partnerD, r.Partner_ID, a); S.partners.deposits += a; }
    else if (r.Type === 'سحب') { add(cbD, cb, -a); add(partnerD, r.Partner_ID, -a); S.partners.withdrawals += a; }
    else if (r.Type === 'بضاعة') { add(partnerD, r.Partner_ID, -a); S.partners.goodsValue += a; S.partners.goodsCost += num_(r.Cost_Value); }
    else if (r.Type === 'أرباح') { add(partnerD, r.Partner_ID, a); S.partners.distributed += a; const k = dayKey_(r.Period_To); if (k > distTo) distTo = k; }
  });
  S.sales.profit = S.sales.total - S.sales.cost;
  S.netProfit = S.sales.profit - S.expenses.total - S.salaries.cost - S.waste.value + S.sorting.gain + S.partners.goodsValue - S.partners.goodsCost
    + (S.adjustments ? S.adjustments.cash + S.adjustments.writeOffs : 0)
    - S.assets.depreciation + S.assets.disposalGain;

  const balances = { cashboxes: {}, parties: {}, holders: {}, workers: {}, partners: {} };
  readSheet_('Cashboxes').slice().forEach(c => {
    if (cbD[c.ID]) updateRow_('Cashboxes', c._row, { Opening_Balance: round_(num_(c.Opening_Balance) + cbD[c.ID], 2) });
    balances.cashboxes[c.Name] = round_(num_(c.Opening_Balance) + (cbD[c.ID] || 0), 2);
  });
  Object.keys(partyD).forEach(name => {
    const d = round_(partyD[name], 2);
    if (!d) return;
    const p = readSheet_('Parties').find(x => clean_(x.Name) === name);
    if (p) updateRow_('Parties', p._row, { Opening_Balance: round_(num_(p.Opening_Balance) + d, 2) });
    else appendObj_('Parties', { ID: newId_('C'), Name: name, Phone: '', Kind: d > 0 ? 'عميل' : 'مورد', Notes: '', Created_At: new Date(), Opening_Balance: d });
    balances.parties[name] = d;
  });
  readSheet_('Workers').slice().forEach(w => {
    if (workerD[w.ID]) updateRow_('Workers', w._row, { Opening_Balance: round_(num_(w.Opening_Balance) + workerD[w.ID], 2) });
  });
  readSheet_('Partners').slice().forEach(p => {
    const bal = round_(num_(p.Opening_Balance) + (partnerD[p.ID] || 0), 2);
    if (partnerD[p.ID]) updateRow_('Partners', p._row, { Opening_Balance: bal });
    if (bal || partnerD[p.ID]) balances.partners[p.Name] = bal;
  });
  if (distTo) saveSetting_('Profit_Closed_To', distTo);
  // التطبيق بيحسب رأس المال المتوقع في تاريخ الإقفال، فيبقى بداية المراجعة الجديدة
  if (data.equityBase && dayKey_(data.equityBase.date)) saveSetting_('Equity_Base', JSON.stringify({ date: dayKey_(data.equityBase.date), value: round_(num_(data.equityBase.value), 2), by: user.username, at: new Date().toISOString(), closed: true }));

  const costBase = costBaseAt_(cutoff);
  PERIOD_SHEETS.forEach(n => {
    if (old[n].length) rewriteRows_(n, all[n].filter(r => old[n].indexOf(r) < 0));
  });
  saveSetting_('Cost_Base', JSON.stringify(costBase));
  Object.keys(holderD).forEach(h => {
    const d = round_(holderD[h], 2);
    if (!d) return;
    appendObj_('Advances', { ID: newId_('ADV'), Date: cutoff, Holder: h, Type: 'افتتاحي', Cashbox_ID: '', Amount: d, Notes: 'رصيد مُرحّل من إقفال ' + HOST.formatDate(cutoff, tz_(), 'yyyy-MM-dd'), User: user.username });
    balances.holders[h] = d;
  });

  S.from = firstDate ? firstDate.toISOString() : '';
  S.cutoff = cutoff.toISOString();
  S.backupHash = clean_(data.backupHash);
  S.balances = balances;
  const roundAll = o => { Object.keys(o).forEach(k => { if (typeof o[k] === 'number') o[k] = round_(o[k], 2); else if (o[k] && typeof o[k] === 'object') roundAll(o[k]); }); };
  roundAll(S);
  const id = newId_('PER');
  appendObj_('Periods', { ID: id, Closed_At: new Date(), Cutoff: cutoff, Summary: JSON.stringify(S), User: user.username });
  audit_(user, 'إقفال فترة', 'الكل', id, null, { cutoff: S.cutoff, records: S.records });
  return { success: true, id: id, summary: S };
}

/* ====================== الإعدادات ====================== */

function saveSetting_(key, value) {
  key = clean_(key);
  if (!key) throw new Error('مفتاح غير صالح');
  const row = findById_('Settings', key, 'Key');
  if (row) updateRow_('Settings', row._row, { Value: value });
  else appendObj_('Settings', { Key: key, Value: value });
  return { success: true };
}

/* ====================== إعادة حساب التكلفة المتوسطة بترتيب التواريخ ======================
   الحساب العادي بيمشي بترتيب التسجيل؛ لو اتعدّلت أو اتمسحت عملية قديمة أو اتسجلت عملية بتاريخ قديم
   المتوسط بيبعد عن الحقيقة. هنا بنعيد تشغيل كل حركات الصنف بترتيب تواريخها:
   الداخل بقيمة (شرا، بضاعة أول المدة، ناتج فرز/استخلاص) بيغيّر المتوسط،
   والخارج (بيع، هالك/جرد، بضاعة شركاء) بتتكتب تكلفته بالمتوسط وقتها. خلطات الفرز ليها حسابها الخاص فمش بتدخل هنا. */
function costBase_() {
  try { const v = JSON.parse(settingValue_('Cost_Base') || '{}'); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; }
}
function costSeq_(id) { const m = /-(\d{12})-/.exec(String(id || '')); return m ? m[1] : ''; }
function costEvents_(matId) {
  const id = String(matId), ev = [];
  const push = (date, rid, o) => ev.push(Object.assign({ t: date === null ? -Infinity : (new Date(date).getTime() || 0), s: costSeq_(rid) }, o));
  openingStockList_().filter(r => String(r.Material_ID) === id).forEach(r => push(null, r.ID, { q: num_(r.Qty), v: num_(r.Qty) * num_(r.Cost), opening: true }));
  readSheet_('Transactions').filter(t => String(t.Material_ID) === id).forEach(t => {
    const q = num_(t.Qty);
    if (q < 0) {
      const src = findById_('Transactions', t.Return_Line), of = clean_(t.Return_Line), tie = { sheet: 'Transactions', rec: t, field: 'Cost_Total' };
      if (t.Type === 'شراء') push(t.Date, t.ID, Object.assign({ q: q, retOut: src ? num_(src.Cost_Total) * -q / num_(src.Qty) : -num_(t.Cost_Total) }, tie));
      else push(t.Date, t.ID, Object.assign({ q: -q, v: -num_(t.Cost_Total), retOf: of }, tie));
    } else if (t.Type === 'شراء') push(t.Date, t.ID, { q, v: t.Cost_Total === '' || t.Cost_Total === undefined || t.Cost_Total === null ? num_(t.Total) : num_(t.Cost_Total) });
    else push(t.Date, t.ID, { q: -q, sheet: 'Transactions', rec: t, field: 'Cost_Total', cq: q });
  });
  // تحت المعاينة: الشراء داخل بقيمته المتوقعة، والبيع خارج بتكلفته لحساب «بضاعة عند العملاء للمعاينة»
  readSheet_('Holds').filter(h => h.Status === 'معلق' && String(h.Material_ID) === id).forEach(h => {
    const q = num_(h.Qty);
    push(h.Date, h.ID, h.Type === 'شراء' ? { q, v: num_(h.Value) } : { q: -q, sheet: 'Holds', rec: h, field: 'Value', cq: q });
  });
  readSheet_('StockMoves').filter(m => String(m.Material_ID) === id).forEach(m => { const w = num_(m.Waste_Qty); if (w) push(m.Date, m.ID, { q: -w, sheet: 'StockMoves', rec: m, field: 'Cost_Value', cq: w }); });
  readSheet_('PartnerTx').filter(r => r.Type === 'بضاعة' && String(r.Material_ID) === id).forEach(r => push(r.Date, r.ID, { q: -num_(r.Qty), sheet: 'PartnerTx', rec: r, field: 'Cost_Value', cq: num_(r.Qty) }));
  readSheet_('Extracts').filter(r => String(r.Material_ID) === id).forEach(r => push(r.Date, r.ID, { q: num_(r.Qty), v: num_(r.Value) }));
  const sorts = readSheet_('Sorts');
  sorts.filter(r => String(r.Material_ID) === id).forEach(r => push(r.Date, r.ID, r.Role === 'ناتج' ? { q: num_(r.Qty), v: num_(r.Value) }
    : { q: -num_(r.Qty), ov: true, wq: num_(r.Waste_Qty), outV: sorts.filter(o => o.Role === 'ناتج' && String(o.Batch_ID) === String(r.Batch_ID)).reduce((s, o) => s + num_(o.Value), 0), sheet: 'Sorts', rec: r, field: 'Value' }));
  // نفس اللحظة: الداخل قبل الخارج
  return ev.sort((a, b) => a.t - b.t || (a.s < b.s ? -1 : a.s > b.s ? 1 : 0) || ((b.v !== undefined) - (a.v !== undefined)));
}
/** تشغيل الحركات: يرجّع المتوسط في الآخر والتعديلات المطلوبة على تكلفة الخارج. until: لحد تاريخ معيّن (للإقفال) */
function costReplay_(mat, until) {
  const periods = readSheet_('Periods').length, base = costBase_()[mat.ID];
  if (periods && !base) return null;
  let ev = costEvents_(mat.ID);
  if (base) { const bt = new Date(base.at).getTime(); ev = ev.filter(e => !e.opening && e.t > bt); }
  let stock = base ? num_(base.q) : 0, avg = base ? num_(base.avg) : 0;
  // رصيد ملوش حركة (رصيد اتكتب وقت إضافة الصنف): بيتحسب بسعر الشراء وقت الإضافة
  const left = round_(num_(mat.Stock) - stock - ev.reduce((s, e) => s + e.q, 0));
  if (left > 0.0001) {
    let p0 = avg;
    if (!base) { const pr = readSheet_('Prices').filter(p => String(p.Material_ID) === String(mat.ID)).sort((a, b) => new Date(a.Date) - new Date(b.Date))[0]; p0 = pr ? num_(pr.Buy_Price) : num_(mat.Buy_Price); }
    ev.unshift({ t: -Infinity, s: '', q: left, v: left * p0 });
  }
  if (until !== undefined) ev = ev.filter(e => e.t <= until);
  if (!base && !avg) { const pr = readSheet_('Prices').filter(p => String(p.Material_ID) === String(mat.ID)).sort((a, b) => new Date(a.Date) - new Date(b.Date))[0]; avg = pr ? num_(pr.Buy_Price) : 0; }
  const fixes = [], pend = [], unit0 = {};
  const done = (e, cost) => { if (!e.rec) return; if (e.cq > 0) unit0[e.rec.ID] = cost / e.cq; const c = round_(cost, 2); if (Math.abs(num_(e.rec[e.field]) - c) > 0.005) fixes.push({ sheet: e.sheet, rec: e.rec, field: e.field, from: num_(e.rec[e.field]), to: c }); };
  ev.forEach(e => {
    if (e.q > 0) {
      // إضافة مخزون / زيادة جرد: بتدخل بمتوسط وقتها، وقيمتها (بالسالب) بتتسجل على الحركة
      if (e.retOf !== undefined) { if (unit0[e.retOf] !== undefined) e.v = e.q * unit0[e.retOf]; done(e, -e.v); }
      else if (e.rec) { const a = stock > 1e-9 ? avg : (avg || num_(mat.Buy_Price)); e.v = e.q * a; done(e, -e.q * a); }
      // اللي اتباع قبل ما يدخل (بالتاريخ) بياخد تكلفة أول دخول بعده
      let q = e.q, v = e.v !== undefined ? e.v : e.q * avg;
      const unit = v / q;
      while (pend.length && q > 1e-9) {
        const p = pend[0], take = Math.min(p.short, q);
        p.cost += take * unit; p.short -= take; q -= take; v -= take * unit;
        if (p.short <= 1e-9) { done(p.e, p.cost); pend.shift(); }
      }
      stock = round_(stock + e.q);
      if (q > 1e-9 && e.v !== undefined) { const b = Math.max(stock - q, 0); avg = round_((b * avg + v) / (b + q), 6); }
    } else if (e.retOut !== undefined) {
      const r = retOutCost_(stock, stock > 1e-9 ? avg : (avg || num_(mat.Buy_Price)), -e.q, e.retOut);
      done(e, -r.v); avg = r.avg; stock = round_(stock + e.q);
    } else if (e.q < 0 && e.ov) {
      // فرز: الأصل بيخسر قيمة النواتج + الهالك بمتوسط وقتها (والباقي متوسطه بيتغير)، ولو خلص بيطلع بقيمته كلها
      const a = stock > 1e-9 ? avg : (avg || num_(mat.Buy_Price)), before = Math.max(stock, 0) * avg, ns = round_(stock + e.q);
      let val;
      if (ns > 1e-9) { val = Math.min(e.outV + e.wq * a, before); avg = round_((before - val) / ns, 6); done(e, val); }
      else {
        // الأصل خلص: بيطلع بقيمته كلها، واللي اتفرز قبل ما يدخل (بالتاريخ) بياخد تكلفة أول دخول بعده زي البيع
        const short = -e.q - Math.max(stock, 0);
        if (short > 1e-9) pend.push({ e, cost: before, short }); else done(e, before);
      }
      stock = ns;
    } else if (e.q < 0) {
      const need = -e.q, a = stock > 1e-9 ? avg : (avg || num_(mat.Buy_Price)), covered = Math.max(Math.min(need, stock), 0);
      if (need - covered > 1e-9) pend.push({ e, cost: covered * a, short: need - covered });
      else done(e, need * a);
      stock = round_(stock + e.q);
    }
  });
  pend.forEach(p => done(p.e, p.cost + p.short * (avg || num_(mat.Buy_Price))));
  return { avg, stock, fixes };
}
/** apply=false: يرجّع الفرق بس من غير ما يكتب */
function rebuildCost_(matId, apply) {
  const mat = findById_('Materials', matId);
  if (!mat || mat.For_Sorting === 'نعم') return null;
  const r = costReplay_(mat);
  if (!r) return null;
  const oldAvg = num_(mat.Avg_Cost), changed = Math.abs(oldAvg - r.avg) > 0.0000005;
  if (apply !== false) {
    r.fixes.forEach(f => { const row = findById_(f.sheet, f.rec.ID); if (row) updateRow_(f.sheet, row._row, { [f.field]: f.to }); });
    if (changed) updateRow_('Materials', mat._row, { Avg_Cost: r.avg });
  }
  return changed || r.fixes.length ? { id: mat.ID, name: mat.Name, from: oldAvg, to: r.avg, lines: r.fixes.length, diff: round_(r.fixes.reduce((s, f) => s + f.to - f.from, 0), 2) } : null;
}
/** فيه حركة للصنف بتاريخ بعد التاريخ ده؟ (يعني العملية دي اتسجلت بتاريخ قديم) */
function costLater_(matId, date) {
  const t = new Date(date).getTime(), id = String(matId);
  if (isNaN(t)) return false;
  return ['Transactions', 'Holds', 'StockMoves', 'PartnerTx', 'Extracts', 'Sorts'].some(n => readSheet_(n).some(r => (n !== 'Holds' || r.Status === 'معلق') && String(r.Material_ID) === id && new Date(r.Date).getTime() > t));
}
/** بعد أي عملية على أصناف: تعديل/حذف ← إعادة حساب دايماً، إضافة ← لو بتاريخ قديم بس */
/** ممنوع أي عملية (حذف/تعديل) تخلّي رصيد صنف في مخزن بالسالب — يعني بضاعة اتباعت أو اتصرفت ومالهاش أصل.
    الرمي هنا بيلغي العملية كلها (الأونلاين ما بيكتبش، والأوفلاين بيرجّع الجداول) */
function stockGuard_() {
  Object.keys(STOCK_TOUCH_).forEach(k => {
    const [m, w] = k.split('|'), q = stockQty_(m, w);
    if (q < -0.0001 && q < STOCK_TOUCH_[k] - 0.0001) {
      const mat = findById_('Materials', m), wh = findById_('Warehouses', w);
      throw new Error('مينفعش: رصيد «' + (mat ? mat.Name : m) + '» في «' + (wh ? wh.Name : w) + '» هيبقى بالسالب (' + round_(q) + '). الكمية دي اتباعت أو اتصرفت بعد كده — عدّل أو احذف الحركات اللي بعدها الأول.');
    }
  });
}
function withCost_(before, after, date, force, fn) {
  const res = fn();
  if (res && res.success !== false) stockGuard_();
  if (res && res.success !== false) {
    const ids = [];
    before.concat(after).forEach(x => { x = String(x || ''); if (x && ids.indexOf(x) < 0) ids.push(x); });
    ids.forEach(id => { if (force || costLater_(id, date || new Date())) rebuildCost_(id); });
  }
  return res;
}
function rowMats_(sheet, id, batchKey) {
  const r = findById_(sheet, id);
  if (r) return batchKey && r[batchKey] ? readSheet_(sheet).filter(x => String(x[batchKey]) === String(r[batchKey])).map(x => x.Material_ID) : [r.Material_ID];
  return batchKey ? readSheet_(sheet).filter(x => String(x[batchKey]) === String(id)).map(x => x.Material_ID) : [];
}
function invoiceMats_(id) {
  let lines = invoiceLines_(id);
  if (!lines.length) { const t = findById_('Transactions', id); if (t) lines = invoiceLines_(t.Invoice_ID || t.ID); }
  return lines.map(l => l.Material_ID);
}
/** المدير: إعادة حساب كل الأصناف (dry: يوريك اللي هيتغير من غير ما يكتب) */
function rebuildCosts_(data, user) {
  const dry = data.dry === true;
  const rows = readSheet_('Materials').map(m => rebuildCost_(m.ID, !dry)).filter(Boolean);
  if (!dry && rows.length) audit_(user, 'إعادة حساب التكلفة', 'Materials', '', null, { items: rows });
  return { success: true, dry, rows, skipped: readSheet_('Periods').length ? readSheet_('Materials').filter(m => m.For_Sorting !== 'نعم' && !costBase_()[m.ID]).length : 0 };
}
/** وقت الإقفال: رصيد وتكلفة كل صنف عند تاريخ الإقفال (بداية إعادة الحساب بعد كده) */
function costBaseAt_(cutoff) {
  const prev = costBase_(), out = {}, t = new Date(cutoff).getTime();
  readSheet_('Materials').forEach(m => {
    if (m.For_Sorting === 'نعم') return;
    const r = costReplay_(m, t);
    if (r) out[m.ID] = { q: r.stock, avg: r.avg, at: new Date(cutoff).toISOString() };
    else if (prev[m.ID]) out[m.ID] = prev[m.ID];
  });
  return out;
}
