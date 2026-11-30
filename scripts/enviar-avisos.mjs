const VENCIVEIS = ["conta", "contas", "cheque", "parcela", "governo"];
const NOMES = { conta: "Boleto", contas: "Conta", cheque: "Cheque", parcela: "Parcela", governo: "Governo" };
const brl = n => Number(n || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export const hojeBR = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
const dif = (a, hoje) => Math.round((new Date(a + "T12:00:00Z") - new Date(hoje + "T12:00:00Z")) / 864e5);
const txt = d => d < 0 ? `VENCIDO HÁ ${-d} ${d === -1 ? "DIA" : "DIAS"}` : d === 0 ? "VENCE HOJE" : d === 1 ? "VENCE AMANHÃ" : `VENCE EM ${d} DIAS`;

export function alertas(docs, hoje) {
  return docs
    .map(x => ({ ...x, k: x.kind || x.tipo, dt: x.data || (x.mes + "-" + String(x.dia || 1).padStart(2, "0")) }))
    .filter(i => VENCIVEIS.includes(i.k) && !i.pago && i.avA != null && i.avA >= 0 && i.dt)
    .filter(i => { const d = i.avA - dif(i.dt, hoje); return d >= 0 && (!i.avR || d < i.avR); })
    .sort((a, b) => a.dt < b.dt ? -1 : a.dt > b.dt ? 1 : 0);
}

export function montar(A, hoje) {
  const venc = A.some(i => dif(i.dt, hoje) < 0);
  const total = A.reduce((s, i) => s + (i.valor || 0), 0);
  const title = (venc ? "⚠️ " : "🔔 ") + A.length + (A.length > 1 ? " pagamentos pendentes" : " pagamento pendente") + " · " + brl(total);
  const linhas = A.slice(0, 5).map(i => `${txt(dif(i.dt, hoje))}: ${i.desc || NOMES[i.k]}${i.de > 1 ? ` ${i.n}/${i.de}` : ""} (${brl(i.valor)})`);
  if (A.length > 5) linhas.push(`+ ${A.length - 5} outros`);
  return { title, body: linhas.join("\n") };
}

async function main() {
  const admin = (await import("firebase-admin")).default, webpush = (await import("web-push")).default;
  const { FIREBASE_SERVICE_ACCOUNT, VAPID_PUBLIC, VAPID_PRIVATE } = process.env;
  if (!FIREBASE_SERVICE_ACCOUNT || !VAPID_PUBLIC || !VAPID_PRIVATE) throw new Error("Faltam os secrets no GitHub.");
  admin.initializeApp({ credential: admin.credential.cert(JSON.parse(FIREBASE_SERVICE_ACCOUNT)) });
  webpush.setVapidDetails("mailto:avisos@financeiro-obaratao.app", VAPID_PUBLIC, VAPID_PRIVATE);
  const snap = await admin.firestore().collection("lancamentos").get();
  const docs = snap.docs.map(d => ({ id: d.id, ...d.data() }));
  const hoje = hojeBR();
  const A = alertas(docs, hoje);
  const subs = snap.docs.filter(d => d.data().kind === "push");
  console.log(`Hoje ${hoje}: ${A.length} aviso(s), ${subs.length} celular(es) cadastrado(s).`);
  if (!A.length || !subs.length) return;
  const payload = JSON.stringify(montar(A, hoje));
  let ok = 0, rem = 0;
  for (const s of subs) {
    try { await webpush.sendNotification(s.data().sub, payload, { TTL: 43200, urgency: "high" }); ok++; }
    catch (e) {
      if (e.statusCode === 404 || e.statusCode === 410) { await s.ref.delete(); rem++; }
      else console.error("Falha ao enviar:", e.statusCode, e.body || e.message);
    }
  }
  console.log(`Enviados: ${ok}. Celulares antigos removidos: ${rem}.`);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch(e => { console.error(e); process.exit(1); });
