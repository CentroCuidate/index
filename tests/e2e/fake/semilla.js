// Datos de partida de una cuenta "real" (inventados) para las pruebas.
const UID = 'UIDTESTDUENA01';
const RUTA = `centrocuidate/users/${UID}/data`;
function semilla() {
  const products = [
    { id: 'p-batido', name: 'Batido vainilla', cat: 'nutricion', stock: 10, minStock: 2, costPrice: 30, sellPrice: 45 },
    { id: 'p-te', name: 'Té concentrado', cat: 'nutricion', stock: 8, minStock: 2, costPrice: 20, sellPrice: 32 },
    { id: 'p-aloe', name: 'Aloe mango', cat: 'nutricion', stock: 6, minStock: 2, costPrice: 25, sellPrice: 38 },
  ];
  for (let i = 0; i < 12; i++) products.push({ id: 'p-x' + i, name: 'Producto ' + i, cat: 'nutricion', stock: 5, minStock: 1, costPrice: 5, sellPrice: 9 });
  products.push({ id: 's-masaje', name: 'Masaje relajante', cat: 'servicios', stock: -1, minStock: 0, costPrice: 0, sellPrice: 40, isService: true });
  const ventas = Array.from({ length: 6 }, (_, i) => ({
    id: 'v-ant' + i, ventaNum: 'VTA-00' + (i + 1), date: '2026-12-0' + (i + 1), time: '10:00', clientName: 'Clienta ' + i,
    items: [{ productId: 'p-te', productName: 'Té concentrado', cat: 'nutricion', qty: 1, sellPrice: 32, costPrice: 20, revenue: 32, cost: 20, profit: 12 }],
    totalRevenue: 32, totalProfit: 12, totalCost: 20, payMethod: 'efectivo' }));
  const clients = Array.from({ length: 6 }, (_, i) => ({ id: 'c' + i, name: 'Clienta ' + i, phone: '60000000' + i, createdAt: '2026-11-01', sesiones: 0, notes: '' }));
  return { _ts: 1766000000000, globalMin: 2, ownerPhone: '', products, reminders: [], stockMovements: [], transfers: [],
    sedes: { cc: { userName: 'Dueña', ventas, ventaCounter: 7, clients, appointments: [], gastos: [], cheques: [], bonos: [], promociones: [], waitingList: [], packBundles: {}, objetivoMes: 0 } } };
}
module.exports = { UID, RUTA, semilla };
