"use client";

import { useEffect, useState } from "react";
import { COMMODITIES, COMMODITY_KEYS, formatRupiah, type Commodity, type ScopedAppState } from "@/lib/types";
import { GambarBahan, PetiPanen, useMobile } from "../components/Panen";
import { Kios } from "../components/PanenHP";
import css from "./Belanja.module.css";

type Group = ScopedAppState["groupSupplySummary"][number];
type Line = { commodity: Commodity; groupId: string; totalKg: number; pricePerKg: number };
type Props = {
  guest?: boolean;
  groups: Group[];
  address: string;
  tab: "kelompok" | "belanja";
  open: (tab: "kelompok" | "belanja") => void;
  lines: Line[];
  change: (lines: Line[]) => void;
  busy: boolean;
  submit: (items: Omit<Line, "groupId">[], date: string, minutes: number) => Promise<boolean>;
};
const stock = (g: Group, c: Commodity) => g.stockByCommodity[c] ?? 0;
const available = (g: Group) => COMMODITY_KEYS.filter(c => stock(g,c) > 0);
const sum = (rows: Line[]) => rows.reduce((a,b)=>a+b.totalKg*b.pricePerKg,0);
const weight = (rows: Line[]) => rows.reduce((a,b)=>a+b.totalKg,0);
const wib = (offset=0) => new Date(Date.now()+3600000*7+offset*86400000).toISOString().slice(0,10);
const label = (c: Commodity) => COMMODITIES[c].label;
const button = "btn btn-utama";

function Field({index}:{index:number}) {
  const [sky,hill,field] = [["#dcead6","#82a974","#266042"],["#faebc8","#cea55e","#7f551e"],["#d8eaec","#6ca69c","#205e54"]][index%3];
  return <svg aria-hidden="true" className={css.art} viewBox="0 0 400 125" preserveAspectRatio="xMidYMid slice">
    <rect width="400" height="125" fill={sky}/><circle cx={300-index%3*90} cy="38" r="25" fill="#fac75b"/>
    <path fill={hill} d="M0 64 85 18Q96 12 116 23L217 68 312 38 400 60V125H0Z"/>
    <path fill="#bfd477" d="M0 56Q90 42 300 118L400 125H0Z"/>
    <path fill={field} d="M0 125Q160 60 400 64V125Z"/>
    {[0,1,2,3].map(i=><path key={i} fill="none" stroke="#d6e697" strokeWidth="4" d={`M${50+i*93} 129Q${222+i*47} ${73+i*10} 405 ${72+i*12}`}/>)}
    <path fill="#fff6da" d="M203 76V55L222 40 244 55V76Z"/><path fill="#dda456" d="M244 55H279V76H244Z"/>
    <path fill="#ae4f30" d="M195 56 222 34H262L286 56H241L222 43 206 56Z"/>
    <g fill="#234c30"><path d="M217 76V61H228V76Z"/><ellipse cx="181" cy="52" rx="8" ry="26"/><ellipse cx="161" cy="59" rx="6" ry="19"/></g>
  </svg>;
}

export type ShoppingLine = Line;
export default function Belanja({guest=false,groups,address,tab,open,lines,change,busy,submit}:Props) {
  const mobile = useMobile();
  const [query,search] = useState("");
  const [crop,filter] = useState("");
  const [village,area] = useState("");
  const [selected,select] = useState("");
  const [date,setDate] = useState(()=>wib(7));
  const [minutes,setMinutes] = useState(120);
  const [review,setReview] = useState(false);
  const [removed,undo] = useState<Line|null>(null);
  const [message,setMessage] = useState("");
  useEffect(() => { setReview(false); setMessage(""); }, [tab]);
  const current = groups.find(g=>g.groupId===selected);
  const byId = (id:string) => groups.find(g=>g.groupId===id);
  const filtered = groups.filter(g=>(!village||g.village===village) &&
    (!crop||available(g).some(c=>c===crop)) &&
    [g.groupName,g.leaderName,g.village,...available(g).map(label)].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  const ids = Array.from(new Set(lines.map(l=>l.groupId)));
  const invalid = lines.some(l=>!Number.isSafeInteger(l.totalKg)||l.totalKg<1||l.pricePerKg<500||l.pricePerKg%500!==0||
    l.totalKg>(byId(l.groupId)?.stockByCommodity[l.commodity]??0)) || !Number.isSafeInteger(sum(lines));
  const go = (t:Props["tab"],id="") => {
    select(id);setReview(false);setMessage("");open(t);
    requestAnimationFrame(()=>document.getElementById("ps-shopping")?.scrollIntoView({block:"start"}));
  };
  function edit(row:Line,kg:number) {
    change(lines.map(l=>l===row?{...l,totalKg:kg}:l));setMessage("");
  }
  function add(g:Group,c:Commodity) {
    const row = lines.find(l=>l.commodity===c&&l.groupId===g.groupId);
    if(row) {edit(row,Math.min(row.totalKg+1,stock(g,c)));}
    else change([...lines,{commodity:c,groupId:g.groupId,totalKg:1,pricePerKg:lines.find(l=>l.commodity===c)?.pricePerKg??COMMODITIES[c].defaultPrice}]);
    undo(null);setMessage(label(c)+" ditambahkan. Ubah jumlah di Daftar Belanja.");
  }
  /** HP: jumlah diatur langsung di rak; 0 berarti bahan keluar dari daftar. */
  function atur(g:Group,c:Commodity,kg:number) {
    const jumlah=Math.max(0,Math.min(Math.round(kg)||0,stock(g,c)));
    const row=lines.find(l=>l.commodity===c&&l.groupId===g.groupId);
    if(!jumlah) change(lines.filter(l=>l!==row));
    else if(row) edit(row,jumlah);
    else change([...lines,{commodity:c,groupId:g.groupId,totalKg:jumlah,pricePerKg:lines.find(l=>l.commodity===c)?.pricePerKg??COMMODITIES[c].defaultPrice}]);
    undo(null);
  }
  function restore() {
    if (!removed || busy) return;
    // Acuan bisa berubah di kelompok lain selama baris ini dihapus.
    const same = lines.find(l=>l.commodity===removed.commodity);
    change([...lines,{...removed,pricePerKg:same?.pricePerKg??removed.pricePerKg}]);
    undo(null);
  }
  async function send() {
    if(guest||!review||invalid||busy||!lines.length||date<wib())return;
    const items = COMMODITY_KEYS.flatMap(commodity=>{
      const rows=lines.filter(l=>l.commodity===commodity);
      return rows.length?[{commodity,totalKg:weight(rows),pricePerKg:rows[0].pricePerKg}]:[];
    });
    if(await submit(items,date,minutes)){change([]);undo(null);setReview(false);select("");}
  }
  const note = <p className={css.note}>Kelompok di daftar ini menjadi referensi stok. Pemasok ditentukan otomatis saat pengajuan. Harga acuan belum termasuk ongkir.</p>;
  const summary = <aside className={"kartu "+css.summary+(tab==="kelompok"?" "+css.sembunyi:"")}>
    <h2 className="judul-seksi">{tab==="kelompok"?"Daftar belanja":"Ringkasan belanja"}</h2>
    {!lines.length&&<p>Pilih bahan dari stok kelompok untuk memulai.</p>}
    {ids.map(id=><div key={id} className={css.row}><span>{byId(id)?.groupName??"Kelompok tidak tersedia"}</span><b>{formatRupiah(sum(lines.filter(l=>l.groupId===id)))}</b></div>)}
    <div className={css.total} aria-live="polite"><span>{weight(lines)} kg</span><b>{formatRupiah(sum(lines))}</b></div>
    {tab==="kelompok"?<button className={button} onClick={()=>go("belanja")}>Buka daftar belanja →</button>:<>
      {!guest && <>
      <label>Tanggal kirim<input type="date" required min={wib()} disabled={review||busy} value={date} onChange={e=>setDate(e.target.value)}/></label>
      <label>Batas respons per tahap<select disabled={review||busy} value={minutes} onChange={e=>setMinutes(Number(e.target.value))}>
        {[30,120,360,1440,1].map(m=><option key={m} value={m}>{m===1?"1 menit (simulasi)":m<60?m+" menit":m/60+" jam"}</option>)}
      </select></label>
      <p className="teks-meta">Tujuan · {address}</p></>}
      {invalid&&<p className="ps-error" role="alert">Masukkan minimal 1 kg per bahan dalam kilogram bulat, sesuai stok. Harga harus kelipatan Rp500 dan minimal Rp500.</p>}
      {!guest&&date<wib()&&<p className="ps-error">Pilih tanggal hari ini atau setelahnya.</p>}
      {review&&<button className="btn" disabled={busy} onClick={()=>setReview(false)}>Ubah daftar</button>}
      {guest ? <button className={button} disabled={invalid||!lines.length}
        onClick={()=>window.location.assign("/login")}>Masuk untuk lanjut belanja</button> :
      <button className={button} disabled={invalid||date<wib()||busy||!lines.length} onClick={()=>review?void send():setReview(true)}>{busy?"Memproses…":review?"Setujui & ajukan pesanan":"Tinjau belanja →"}</button>}
    </>}
    {note}
  </aside>;
  return <div id="ps-shopping" className={css.root}>
    <div className={css.row+" "+css.kepala}>
      <div><h2 className={css.title}>{tab==="kelompok"?"Kelompok tani":review?"Periksa sebelum mengajukan":"Daftar belanja"}</h2>
      <p>{guest && tab==="kelompok" ? "Pilih bahan segar dari kelompok tani di Magelang." : tab==="kelompok"?"Cari pasokan dari kelompok tani di sekitar dapur Anda.":lines.length?new Set(lines.map(l=>l.commodity)).size+" jenis bahan · "+ids.length+" kelompok acuan · "+weight(lines)+" kg":"Belum ada bahan yang dipilih."}</p></div>
      {tab==="kelompok"?<button className="btn" onClick={()=>go("belanja")}>Daftar belanja ({lines.length}) →</button>:<button className="btn" disabled={busy} onClick={()=>go("kelompok")}>+ Pilih bahan</button>}
    </div>
    {guest && <p className="teks-meta">Stok dan jarak di sini merupakan contoh. Masuk sebagai pembeli untuk melihat stok terkini dan jarak dari dapur Anda.</p>}
    {tab==="kelompok"&&!current&&<>
      {mobile?<>
        <div><input aria-label="Cari kelompok, ketua atau bahan" type="search" value={query} onChange={e=>search(e.target.value)} placeholder="Cari kelompok, ketua, atau bahan"/></div>
        <div className={css.pilihBahan} role="group" aria-label="Pilih bahan">
          <button type="button" aria-pressed={!crop} onClick={()=>filter("")}><PetiPanen bahan={["tomat","wortel","bayam"]}/>Semua</button>
          {COMMODITY_KEYS.map(c=><button key={c} type="button" aria-pressed={crop===c} onClick={()=>filter(crop===c?"":c)}><GambarBahan commodity={c}/>{label(c)}</button>)}
        </div>
        <div className={css.row}><b aria-live="polite">{filtered.length} kelompok</b>
          <select className={css.desa} aria-label="Desa" value={village} onChange={e=>area(e.target.value)}><option value="">Semua desa</option>{Array.from(new Set(groups.map(g=>g.village))).map(v=><option key={v}>{v}</option>)}</select></div>
      </>:<>
      <div className={css.filters}>
        <input aria-label="Cari kelompok, ketua atau bahan" type="search" value={query} onChange={e=>search(e.target.value)} placeholder="Cari kelompok, ketua, atau bahan"/>
        <select aria-label="Desa" value={village} onChange={e=>area(e.target.value)}><option value="">Semua desa</option>{Array.from(new Set(groups.map(g=>g.village))).map(v=><option key={v}>{v}</option>)}</select>
        <select aria-label="Komoditas" value={crop} onChange={e=>filter(e.target.value)}><option value="">Semua bahan</option>{COMMODITY_KEYS.map(c=><option key={c} value={c}>{label(c)}</option>)}</select>
      </div>
      <div className={css.row}><b aria-live="polite">{filtered.length} kelompok ditemukan</b><button className="btn btn-kecil" onClick={()=>{search("");filter("");area("");}}>Atur ulang</button></div>
      </>}
      <div className={css.tiles}>{filtered.map(g=>mobile?<Kios key={g.groupId} urutan={groups.indexOf(g)} nama={g.groupName} keterangan={g.jarakKm+" km, "+g.farmerCount+" petani, ketua "+g.leaderName}
        stok={crop?{[crop]:stock(g,crop as Commodity)}:g.stockByCommodity}>
        <button className={button} onClick={()=>go("kelompok",g.groupId)}>Lihat stok</button></Kios>:<section key={g.groupId} className={css.tile}><Field index={groups.indexOf(g)}/>
        <div className={css.body}><span className="teks-meta">{g.village} · {g.jarakKm} km</span><h3>{g.groupName}</h3>
        <p>Ketua {g.leaderName} · {g.farmerCount} petani</p><div className={css.chips}>{available(g).slice(0,4).map(c=><span key={c}>{label(c)}</span>)}{available(g).length>4&&<span>+{available(g).length-4}</span>}{!available(g).length&&"Stok kosong"}</div>
        <button className={button} onClick={()=>go("kelompok",g.groupId)}>Lihat profil & stok →</button></div>
      </section>)}</div>
      {!filtered.length&&<p>Coba hapus filter atau periksa kembali data pasokan.</p>}
    </>}
    {tab==="kelompok"&&current&&<>
      <button className="btn" onClick={()=>go("kelompok")}>← Semua kelompok</button>
      {mobile&&<Kios urutan={groups.indexOf(current)} nama={current.groupName} keterangan={current.jarakKm+" km, "+current.farmerCount+" petani, ketua "+current.leaderName} stok={current.stockByCommodity}>
        <ul className={css.rakBelanja}>{COMMODITY_KEYS.map(c=>{
          const kg=stock(current,c), qty=lines.find(l=>l.groupId===current.groupId&&l.commodity===c)?.totalKg??0;
          return <li key={c} className={qty?css.terpilih:""}>
            <GambarBahan commodity={c}/><b>{label(c)}</b>
            <span>{formatRupiah(COMMODITIES[c].defaultPrice)}/kg</span><small>{kg?"Stok "+kg.toLocaleString("id-ID")+" kg":"Habis"}</small>
            {!qty?<button type="button" className="btn" aria-label={"Tambah "+label(c)} disabled={busy||!kg} onClick={()=>atur(current,c,5)}>Tambah</button>:
            <div className="kebun-atur"><button type="button" aria-label={"Kurangi "+label(c)+" 5 kg"} disabled={busy} onClick={()=>atur(current,c,qty-5)}>−</button>
              <input type="number" inputMode="numeric" min={0} max={kg} aria-label={"Jumlah "+label(c)+" dalam kg"} value={qty} disabled={busy} onFocus={e=>e.target.select()} onChange={e=>e.target.value&&atur(current,c,Number(e.target.value))}/>
              <button type="button" aria-label={"Tambah "+label(c)+" 5 kg"} disabled={busy||qty>=kg} onClick={()=>atur(current,c,qty+5)}>+</button></div>}
          </li>;})}</ul>
      </Kios>}
      {!mobile&&<div className={css.columns}><section className={css.tile}>
        <Field index={groups.indexOf(current)}/>
        <div className={css.body}>
          <h3>{current.groupName}</h3><p>{current.village} · {current.jarakKm} km {guest ? "dari titik acuan" : "dari dapur"}</p>
          <p>Ketua {current.leaderName} · {current.farmerCount} petani aktif</p>
          <h3>Stok kelompok</h3><div role="status" className="teks-meta">{message}</div>
          {COMMODITY_KEYS.map(c=>{
            const kg=stock(current,c);
            const qty=lines.find(l=>l.groupId===current.groupId&&l.commodity===c)?.totalKg??0;
            return <div className={css.product} key={c}>
              <GambarBahan commodity={c} className={css.bahan}/>
              <div><b>{label(c)}</b><p className="teks-meta">{kg} kg tersedia · Acuan {formatRupiah(COMMODITIES[c].defaultPrice)}/kg</p></div>
              <button className="btn" disabled={busy||qty>=kg} onClick={()=>add(current,c)}>{kg<=0?"Habis":qty>=kg?"Stok terpenuhi":qty?"+ 1 kg · "+qty+" kg di daftar":"+ Tambah 1 kg"}</button>
            </div>;
          })}
        </div></section>{summary}</div>}
    </>}
    {tab==="kelompok"&&lines.length>0&&<div className={css.keranjang}>
      <span><b>{lines.length} bahan, {weight(lines)} kg</b>{formatRupiah(sum(lines))}</span>
      <button type="button" className={button} onClick={()=>go("belanja")}>Buka daftar</button>
    </div>}
    {tab==="belanja"&&<>
      {!review&&removed&&<div className={css.row} role="status">{label(removed.commodity)} dihapus.
        <button className="btn" disabled={busy} onClick={restore}>Kembalikan</button></div>}
      {!lines.length?<section className={"kartu "+css.kosong}>{mobile&&<PetiPanen bahan={[]}/>}<h3>Mulai dari kelompok tani</h3><p>Pilih kelompok, lalu tambahkan bahan yang dibutuhkan dapur Anda.</p>
        <button className={button} onClick={()=>go("kelompok")}>Lihat stok kelompok →</button></section>:
        <div className={css.columns}><div className="grid">
          {ids.map(id=>{
            const group=byId(id), rows=lines.filter(l=>l.groupId===id);
            return <section className="kartu" key={id}>
              <div className={css.row}><div><h3>{group?.groupName??"Kelompok tidak tersedia"}</h3>
              {group&&<p className="teks-meta">{group.leaderName} · {group.village} · {group.jarakKm} km</p>}</div>
              {!review&&group&&<button className="btn btn-kecil" onClick={()=>go("kelompok",id)}>Lihat profil</button>}</div>
              {rows.map(row=>{
                const c=row.commodity, max=group?stock(group,c):0;
                return <div className={css.entry} key={c}>
                  <GambarBahan commodity={c} className={css.bahan}/>
                  <div><b>{label(c)}</b><p className="teks-meta">Stok {max} kg</p>{row.totalKg>max&&<span className="ps-error">Kurang {row.totalKg-max} kg</span>}</div>
                  {review?<span>{row.totalKg} kg × {formatRupiah(row.pricePerKg)}</span>:<>
                    <label>Jumlah (kg)<input type="number" min={1} max={max} step={1} required aria-invalid={!Number.isSafeInteger(row.totalKg)||row.totalKg<1||row.totalKg>max} value={row.totalKg||""} disabled={busy}
                      onChange={e=>edit(row,Number(e.target.value))}/></label>
                    <label>Acuan Rp/kg<input type="number" min={500} step={500} required aria-invalid={row.pricePerKg<500||row.pricePerKg%500!==0} value={row.pricePerKg||""} disabled={busy}
                      onChange={e=>change(lines.map(l=>l.commodity===c?{...l,pricePerKg:Number(e.target.value)}:l))}/></label>
                  </>}
                  <div><b>{formatRupiah(sum([row]))}</b>{!review&&<div><button className="btn btn-kecil btn-tolak" disabled={busy}
                    onClick={()=>{undo(row);change(lines.filter(l=>l!==row));}}>Hapus</button></div>}</div>
                </div>;
              })}
              <div className={css.total}>Subtotal · {weight(rows)} kg<b>{formatRupiah(sum(rows))}</b></div>
            </section>;
          })}
          <p className="teks-meta">Bahan yang sama memakai satu harga acuan dan digabung saat diajukan. {guest ? "Daftar akan ikut saat Anda masuk sebagai pembeli di tab ini." : "Daftar ini hanya tersimpan selama halaman terbuka."}</p>
        </div>{summary}</div>}
    </>}
  </div>;
}

