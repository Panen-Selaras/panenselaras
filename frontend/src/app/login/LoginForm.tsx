"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { DEMO_ACCOUNT_HINTS, type Role } from "@/lib/types";
import { useMobile } from "../components/Panen";
import { DaftarHP, MasukHP } from "../components/hp/Tamu";
import { FieldArt, GuestHeader, LOCATION_PRESETS } from "../components/PortalShared";

interface GroupOption {
  id: string;
  name: string;
  village: string;
}

export default function LoginForm({
  groups,
  initialMode = "login",
}: {
  groups: GroupOption[];
  initialMode?: "login" | "register";
}) {
  const mobile = useMobile();
  const [mode, setMode] = useState<"login" | "register">(initialMode);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const loginTabRef = useRef<HTMLButtonElement | null>(null);
  const registerTabRef = useRef<HTMLButtonElement | null>(null);

  // Form Masuk
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);

  // Form Daftar
  const [regRole, setRegRole] = useState<"pembeli" | "petani">("pembeli");
  const [regName, setRegName] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [showRegPass, setShowRegPass] = useState(false);
  const [regAddress, setRegAddress] = useState("Jl. Soekarno-Hatta, Magelang");
  const [regGroupId, setRegGroupId] = useState(groups[0]?.id ?? "harapan-makmur");
  const [regVillage, setRegVillage] = useState(groups[0]?.village ?? "Desa Sukamaju");
  const [regLandHa, setRegLandHa] = useState(0.6);
  const [regLat, setRegLat] = useState(-7.565);
  const [regLng, setRegLng] = useState(110.275);
  const [regCabai, setRegCabai] = useState(80);
  const [regTomat, setRegTomat] = useState(100);

  async function doLogin(loginEmail: string, loginPass: string) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: loginEmail.trim(), password: loginPass }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Email atau kata sandi tidak sesuai.");
      window.location.assign(data.redirectTo);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal masuk ke akun.");
      setBusy(false);
    }
  }

  function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    void doRegister(
      regRole === "pembeli"
        ? {
            role: "pembeli",
            name: regName.trim(),
            email: regEmail.trim(),
            password: regPassword,
            address: regAddress.trim(),
            lat: regLat,
            lng: regLng,
          }
        : {
            role: "petani",
            name: regName.trim(),
            email: regEmail.trim(),
            password: regPassword,
            groupId: regGroupId,
            village: regVillage.trim(),
            landHa: regLandHa,
            lat: regLat,
            lng: regLng,
            stock: {
              "cabai-rawit": regCabai,
              tomat: regTomat,
              kangkung: 120,
              bayam: 100,
            },
          },
    );
  }

  async function doRegister(payload: Record<string, unknown>) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Gagal mendaftarkan akun.");
      window.location.assign(data.redirectTo);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mendaftar.");
      setBusy(false);
    }
  }

  function handleTabKeyDown(e: React.KeyboardEvent<HTMLButtonElement>) {
    if (e.key === "ArrowRight" || e.key === "ArrowLeft" || e.key === "Home" || e.key === "End") {
      e.preventDefault();
      const next =
        e.key === "Home"
          ? "login"
          : e.key === "End"
            ? "register"
            : mode === "login"
              ? "register"
              : "login";
      setMode(next);
      setError(null);
      if (next === "login") loginTabRef.current?.focus();
      else registerTabRef.current?.focus();
    }
  }

  if (mobile) {
    return initialMode === "register" ? (
      <DaftarHP busy={busy} error={error} groups={groups} daftar={(isi) => void doRegister(isi)} />
    ) : (
      <MasukHP busy={busy} error={error} masuk={(e, sandi) => void doLogin(e, sandi)} />
    );
  }

  const groupedHints: { role: Role; title: string; items: typeof DEMO_ACCOUNT_HINTS }[] = [
    { role: "pembeli", title: "Pembeli (Usaha Catering)", items: DEMO_ACCOUNT_HINTS.filter((h) => h.role === "pembeli") },
    { role: "ketua", title: "Ketua Kelompok Tani", items: DEMO_ACCOUNT_HINTS.filter((h) => h.role === "ketua") },
    { role: "petani", title: "Petani Anggota", items: DEMO_ACCOUNT_HINTS.filter((h) => h.role === "petani") },
    { role: "juri", title: "Audit & Penilaian", items: DEMO_ACCOUNT_HINTS.filter((h) => h.role === "juri") },
  ];

  return (
    <div className="shell">
      <GuestHeader activeNav="login" subtitle="Masuk atau buat akun baru untuk mulai berkoordinasi." />

      <main id="main-content" tabIndex={-1}>
        <div className="ps-head">
          <div>
            <h1 className="ps-title">{mode === "login" ? "Masuk ke PanenSelaras" : "Daftar akun baru"}</h1>
            <p className="ps-subtitle">
              {mode === "login"
                ? "Gunakan email dan kata sandi akun Anda untuk membuka ruang kerja sesuai peran."
                : "Buat akun Pembeli Usaha Catering atau Petani Anggota untuk terhubung ke jaringan pasokan."}
            </p>
          </div>
          <Link href="/" className="btn">
            Lihat katalog kelompok
          </Link>
        </div>

        <div className="ps-auth-wrap">
          <section className="ps-tile is-priority">
            <div className="ps-tile-body">
              <div className="auth-tabs" role="tablist" aria-label="Pilih mode autentikasi">
                <button
                  ref={loginTabRef}
                  type="button"
                  role="tab"
                  id="auth-tab-login"
                  aria-selected={mode === "login"}
                  aria-controls="auth-panel-login"
                  tabIndex={mode === "login" ? 0 : -1}
                  className={`auth-tab${mode === "login" ? " aktif" : ""}`}
                  onClick={() => {
                    setMode("login");
                    setError(null);
                  }}
                  onKeyDown={handleTabKeyDown}
                >
                  Masuk
                </button>
                <button
                  ref={registerTabRef}
                  type="button"
                  role="tab"
                  id="auth-tab-register"
                  aria-selected={mode === "register"}
                  aria-controls="auth-panel-register"
                  tabIndex={mode === "register" ? 0 : -1}
                  className={`auth-tab${mode === "register" ? " aktif" : ""}`}
                  onClick={() => {
                    setMode("register");
                    setError(null);
                  }}
                  onKeyDown={handleTabKeyDown}
                >
                  Daftar akun baru
                </button>
              </div>

              {error && (
                <div className="auth-error" role="alert">
                  {error}
                </div>
              )}

              {mode === "login" ? (
                <div role="tabpanel" id="auth-panel-login" aria-labelledby="auth-tab-login">
                  <form
                    className="auth-form"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void doLogin(email, password);
                    }}
                  >
                    <label>
                      Email
                      <input
                        type="email"
                        required
                        autoComplete="email"
                        placeholder="nama@usahaanda.id"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                      />
                    </label>
                    <label>
                      Kata sandi
                      <div className="ps-password-wrap">
                        <input
                          type={showPass ? "text" : "password"}
                          required
                          autoComplete="current-password"
                          placeholder="Masukkan kata sandi"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                        />
                        <button
                          type="button"
                          className="ps-password-toggle"
                          aria-label={showPass ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                          onClick={() => setShowPass((v) => !v)}
                        >
                          {showPass ? "Tutup" : "Lihat"}
                        </button>
                      </div>
                    </label>
                    <button type="submit" className="btn btn-utama" disabled={busy}>
                      {busy ? "Memeriksa sesi..." : "Masuk ke portal"}
                    </button>
                    <p className="teks-meta" style={{ margin: 0 }}>
                      Belum punya akun?{" "}
                      <button
                        type="button"
                        className="btn btn-kecil"
                        style={{ marginLeft: "0.35rem" }}
                        onClick={() => {
                          setMode("register");
                          setError(null);
                        }}
                      >
                        Daftar akun baru
                      </button>
                    </p>
                  </form>
                </div>
              ) : (
                <div role="tabpanel" id="auth-panel-register" aria-labelledby="auth-tab-register">
                  <form className="auth-form" onSubmit={handleRegister}>
                    <div>
                      <span style={{ display: "block", fontSize: "0.875rem", fontWeight: 600, marginBottom: "0.4rem" }}>
                        Pilih peran akun
                      </span>
                      <div className="ps-role-switch" role="radiogroup" aria-label="Pilih peran akun">
                        <button
                          type="button"
                          role="radio"
                          aria-checked={regRole === "pembeli"}
                          className={`ps-role-option${regRole === "pembeli" ? " aktif" : ""}`}
                          onClick={() => {
                            setRegRole("pembeli");
                            setRegLat(-7.565);
                            setRegLng(110.275);
                          }}
                        >
                          <strong>Pembeli Catering</strong>
                          <span>Buat pesanan &amp; terima pasokan</span>
                        </button>
                        <button
                          type="button"
                          role="radio"
                          aria-checked={regRole === "petani"}
                          className={`ps-role-option${regRole === "petani" ? " aktif" : ""}`}
                          onClick={() => {
                            setRegRole("petani");
                            setRegLat(-7.548);
                            setRegLng(110.265);
                          }}
                        >
                          <strong>Petani Anggota</strong>
                          <span>Kelola stok &amp; terima kuota</span>
                        </button>
                      </div>
                    </div>

                    <div className="auth-two">
                      <label>
                        {regRole === "pembeli" ? "Nama Usaha Catering" : "Nama Lengkap Petani"}
                        <input
                          type="text"
                          required
                          placeholder={regRole === "pembeli" ? "Usaha Catering Borobudur" : "Pak Agus"}
                          value={regName}
                          onChange={(e) => setRegName(e.target.value)}
                        />
                      </label>
                      <label>
                        Email aktif
                        <input
                          type="email"
                          required
                          autoComplete="email"
                          placeholder="nama@contoh.id"
                          value={regEmail}
                          onChange={(e) => setRegEmail(e.target.value)}
                        />
                      </label>
                    </div>

                    <label>
                      Kata sandi (minimal 4 karakter)
                      <div className="ps-password-wrap">
                        <input
                          type={showRegPass ? "text" : "password"}
                          required
                          minLength={4}
                          autoComplete="new-password"
                          placeholder="Buat kata sandi"
                          value={regPassword}
                          onChange={(e) => setRegPassword(e.target.value)}
                        />
                        <button
                          type="button"
                          className="ps-password-toggle"
                          aria-label={showRegPass ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                          onClick={() => setShowRegPass((v) => !v)}
                        >
                          {showRegPass ? "Tutup" : "Lihat"}
                        </button>
                      </div>
                    </label>

                    {regRole === "pembeli" ? (
                      <>
                        <label>
                          Alamat Usaha Catering
                          <input
                            type="text"
                            required
                            value={regAddress}
                            onChange={(e) => setRegAddress(e.target.value)}
                          />
                        </label>
                        <div className="cmd-chips" style={{ marginTop: 0 }}>
                          {LOCATION_PRESETS.slice(0, 3).map((p) => (
                            <button
                              key={p.label}
                              type="button"
                              className="cmd-chip"
                              onClick={() => {
                                setRegLat(p.lat);
                                setRegLng(p.lng);
                                setRegAddress(p.address);
                              }}
                            >
                              Area: {p.label}
                            </button>
                          ))}
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="auth-two">
                          <label>
                            Gabung kelompok tani
                            <select
                              value={regGroupId}
                              onChange={(e) => {
                                const gid = e.target.value;
                                setRegGroupId(gid);
                                const found = groups.find((g) => g.id === gid);
                                if (found) setRegVillage(found.village);
                              }}
                            >
                              {groups.map((g) => (
                                <option key={g.id} value={g.id}>
                                  {g.name} ({g.village})
                                </option>
                              ))}
                            </select>
                          </label>
                          <label>
                            Nama desa
                            <input
                              type="text"
                              required
                              value={regVillage}
                              onChange={(e) => setRegVillage(e.target.value)}
                            />
                          </label>
                        </div>
                        <div className="auth-two">
                          <label>
                            Luas lahan (ha)
                            <input
                              type="number"
                              step="0.1"
                              min={0.1}
                              value={regLandHa}
                              onChange={(e) => setRegLandHa(Number(e.target.value))}
                            />
                          </label>
                          <label>
                            Stok awal Cabai Rawit (kg)
                            <input
                              type="number"
                              min={0}
                              value={regCabai}
                              onChange={(e) => setRegCabai(Number(e.target.value))}
                            />
                          </label>
                        </div>
                        <label>
                          Stok awal Tomat (kg)
                          <input
                            type="number"
                            min={0}
                            value={regTomat}
                            onChange={(e) => setRegTomat(Number(e.target.value))}
                          />
                        </label>
                      </>
                    )}

                    <div className="auth-two">
                      <label>
                        Latitude (peta)
                        <input
                          type="number"
                          step="0.001"
                          value={regLat}
                          onChange={(e) => setRegLat(Number(e.target.value))}
                        />
                      </label>
                      <label>
                        Longitude (peta)
                        <input
                          type="number"
                          step="0.001"
                          value={regLng}
                          onChange={(e) => setRegLng(Number(e.target.value))}
                        />
                      </label>
                    </div>

                    <button type="submit" className="btn btn-utama" disabled={busy}>
                      {busy ? "Mendaftarkan akun..." : "Buat akun & masuk"}
                    </button>
                  </form>
                </div>
              )}
            </div>
          </section>

          <aside className="ps-tile">
            <FieldArt index={0} />
            <div className="ps-tile-body">
              <span className="teks-meta">Empat ruang kerja terpisah</span>
              <h2 className="judul-seksi" style={{ margin: 0 }}>
                Koordinasi panen sesuai peran Anda
              </h2>
              <p className="redup" style={{ margin: 0 }}>
                Setelah masuk, sistem mengarahkan akun Anda secara otomatis ke portal khusus peran Anda dengan hak
                akses data yang terisolasi.
              </p>

              <div className="ps-chips">
                <span>Pembeli Usaha Catering</span>
                <span>Ketua Kelompok</span>
                <span>Petani Anggota</span>
                <span>Audit Juri</span>
              </div>

              <div className="ps-divider-row">
                <p className="ps-note">
                  Jika Anda sudah memilih bahan di katalog sebelum masuk, daftar belanja Anda otomatis terbawa ke
                  Portal Pembeli setelah masuk.
                </p>
              </div>

              <details className="ps-demo-drawer" id="akun-demo">
                <summary>Akses akun uji coba &amp; penilaian juri (sandi: demo123)</summary>
                <p className="teks-meta" style={{ margin: "0.45rem 0 0.65rem" }}>
                  Pilih salah satu akun simulasi di bawah untuk masuk cepat tanpa mengetik ulang sandi.
                </p>
                {groupedHints.map((grp) => (
                  <div key={grp.role} className="demo-group">
                    <h3 className="demo-group-label" style={{ margin: "0 0 0.4rem" }}>
                      {grp.title}
                    </h3>
                    <div className="demo-list">
                      {grp.items.map((acc) => (
                        <button
                          key={acc.id}
                          type="button"
                          className="demo-btn"
                          disabled={busy}
                          onClick={() => {
                            setEmail(acc.email);
                            void doLogin(acc.email, "demo123");
                          }}
                        >
                          <span className="demo-btn-meta">
                            <strong>{acc.name}</strong>
                            <span className="demo-group-badge">{acc.groupLabel}</span>
                            <span>
                              {acc.email} · {acc.subtitle}
                            </span>
                          </span>
                          <span className="badge badge-info">Masuk</span>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </details>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
