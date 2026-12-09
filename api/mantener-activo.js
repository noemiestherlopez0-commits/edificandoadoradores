// Vercel llama a esta dirección una vez por día (ver "crons" en vercel.json).
// Hace una consulta chiquita a Supabase para que el plan gratis no pause la base por falta de uso.
// Necesita las variables SUPABASE_URL y SUPABASE_KEY (la clave pública "publishable") en Vercel.
module.exports = async (req, res) => {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_KEY;
  if (!url || !key) return res.status(200).json({ ok: false, motivo: 'Supabase sin configurar' });
  try {
    const r = await fetch(`${url}/rest/v1/canciones?select=slug&limit=1`, { headers: { apikey: key } });
    return res.status(r.ok ? 200 : 502).json({ ok: r.ok, estado: r.status });
  } catch (e) {
    return res.status(502).json({ ok: false, motivo: e.message });
  }
};
