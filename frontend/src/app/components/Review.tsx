"use client";
import { formatRupiah, formatTanggal, type Schedule, type ScopedAppState } from "@/lib/types";
import { hitungBagiHasil } from "@/lib/client-tools";

export function ScheduleSummary({schedule:s,state}:{schedule:Schedule;state:ScopedAppState}) {
  const active=s.items.filter(i=>i.status!=="keluar");
  const location=state.groups.find(g=>g.id===s.groupId)?.name;
  const shift=active.filter(i=>i.previousPlantDate);
  const byWeek=[...active].sort((a,b)=>a.plantWeek-b.plantWeek);
  return <div className="ps-review">
    <strong>{s.chairApprovedAt?"Disetujui ketua":s.coverageNote?"Jadwal belum lengkap":state.user.role==="petani"&&active.every(i=>i.status==="disetujui")?"Menunggu anggota lain atau ketua":active.length&&active.every(i=>i.status==="disetujui")?"Menunggu validasi ketua":"Menunggu petani"}</strong>
    <p className="teks-meta">{location} • {s.weatherUpdatedAt?"Cuaca diperiksa "+new Date(s.weatherUpdatedAt).toLocaleString("id-ID",{timeZone:"Asia/Jakarta"})+" WIB":"Cuaca estimasi lokal"}</p>
    <p>{s.yieldKgHa?"Proyeksi per giliran dibatasi luas lahan × "+s.yieldKgHa+" kg/ha.":"Target per giliran belum memperhitungkan luas lahan."}</p>
    {s.coverageNote&&<p className="ps-error">{s.coverageNote}</p>}
    {shift.map(i=><p key={i.slotId}>Hujan lebat • usulan tanam {formatTanggal(i.previousPlantDate!)} berubah menjadi {formatTanggal(i.plantDate)}.</p>)}
    <details><summary>Target dan hasil panen per giliran</summary>
      {byWeek.map((i,index)=><div key={i.slotId}>
        {state.user.role!=="petani" && index>0 && i.plantWeek-byWeek[index-1].plantWeek>1 &&
          <p className="ps-error">{i.plantWeek-byWeek[index-1].plantWeek-1} minggu tanpa pasokan terjadwal</p>}
        <p>{formatTanggal(i.harvestDate)} • target {s.weeklyKg} kg • rencana {i.kg} kg • kurang {s.weeklyKg-i.kg} kg • {i.harvestedKg===undefined?"belum dilaporkan":
          "panen "+i.harvestedKg+" kg • kurang "+Math.max(0,s.weeklyKg-i.harvestedKg)+" kg"}</p>
      </div>)}
    </details>
  </div>;
}

export function Impact({state}:{state:ScopedAppState}) {
  const received=state.orders.filter(o=>o.deliveryStatus==="diterima");
  const complete=received.filter(o=>o.totalKg===(o.originalTotalKg??o.totalKg));
  const closed=received.length+state.orders.filter(o=>o.status==="gagal").length;
  const signed=state.orders.filter(o=>o.acceptedAt);
  const avg=signed.reduce((n,o)=>n+Date.parse(o.acceptedAt!)-Date.parse(o.createdAt),0)/(signed.length||1)/60000;
  const totals=new Map<string,{kg:number;value:number}>();
  for (const order of received) for(const p of hitungBagiHasil(order.quotas,order).perPetani) {
    const row=totals.get(p.farmerId)??{kg:0,value:0};
    row.kg+=p.kg;row.value+=p.nilai;totals.set(p.farmerId,row);
  }
  return <section className="ps-tile"><div className="ps-tile-body">
    <h2 className="judul-seksi" style={{margin:0}}>Hasil pengadaan • data demo</h2>
    <p style={{margin:0}}>{complete.length} pesanan diterima penuh dari {closed} pesanan yang sudah ditutup. {received.length-complete.length} diterima sebagian, {closed-received.length} gagal atau batal. {state.orders.length-closed} masih diproses.</p>
    <p style={{margin:0}}>{signed.length?"Rata-rata dari pemesanan hingga kontrak disetujui "+avg.toFixed(1)+" menit ("+signed.length+" kontrak).":"Belum ada kontrak dengan waktu persetujuan."}</p>
    <details><summary>Kontribusi dan nilai kotor petani</summary>
      {totals.size===0&&<p>Menunggu penerimaan pertama.</p>}
      {Array.from(totals).map(([id,t])=><p key={id}>{state.farmers.find(f=>f.id===id)?.name} • {t.kg} kg • {formatRupiah(t.value)}</p>)}
      <p className="teks-meta">Berdasarkan barang diterima. Belum memperhitungkan biaya dan pembayaran.</p>
    </details>
  </div></section>;
}
