import express from 'express';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const app = express();
app.use(express.json({ limit: '1mb' }));

const ANALYTICS_PATH = path.resolve(process.cwd(), 'data/processed/zippto_analytics.json');
const SQL_PATH = path.resolve(process.cwd(), 'sql/zippto_night_owl_analysis.sql');

let cachedAnalytics: any = null;
let cachedSql = '';

function loadArtifacts() {
  if (!cachedAnalytics && fs.existsSync(ANALYTICS_PATH)) {
    cachedAnalytics = JSON.parse(fs.readFileSync(ANALYTICS_PATH, 'utf-8'));
  }
  if (!cachedSql && fs.existsSync(SQL_PATH)) {
    cachedSql = fs.readFileSync(SQL_PATH, 'utf-8');
  }
}

loadArtifacts();

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

function buildDataGroundingContext(data: any): string {
  const s = data.summary;
  const exp = data.experiment;
  const b = data.bonus;
  const cityLines = data.cityEconomics
    .map(
      (c: any) =>
        `- ${c.city}: nightOrders=${c.nightOrders}, orders/store/night=${c.ordersPerStoreNight}, nightAOV=₹${c.aov}, preStoreCM=₹${c.preStoreCmPerOrder}/ord, storeCost56=₹${c.storeCostPerOrder56}/ord, CM56=₹${c.cmPerOrder56}/ord (total ₹${c.totalCm56}), CM57=₹${c.cmPerOrder57}/ord, controlPreCM=₹${c.controlPreCmPerOrder}/ord, optimized(${c.optimizedHubs} hubs + ₹25 fee)=₹${c.optimizedCmPerOrder}/ord (total ₹${c.optimizedTotalCm56}), netGMV(all)=₹${c.totalNetGmv}`
    )
    .join('\n');

  const storeLines = data.storeMetrics
    .map(
      (st: any) =>
        `- ${st.storeId} (${st.city}): ${st.nightOrders} orders (${st.ordersPerNight}/night), preCM=₹${st.preStoreCmPerOrder}, CM56=₹${st.cmPerOrder56}, onTime=${st.onTimePct}%`
    )
    .join('\n');

  const weekLines = exp.weeklyNovelty
    .map(
      (w: any) =>
        `- ${w.label}: free=${w.treatPerUser}/user (${w.treatOrders}), ctrl=${w.ctrlPerUser}/user (${w.ctrlOrders}), lift=${w.liftPct}%, p=${w.p.toExponential(2)}`
    )
    .join('\n');

  const expMetricsLines = exp.metrics
    .map(
      (m: any) =>
        `- ${m.label}: free=${m.treatment}, ctrl=${m.control}, diff=${m.diff} (95% CI [${m.ciLow}, ${m.ciHigh}]), lift=${m.liftPct}%, p=${m.p.toExponential(2)}`
    )
    .join('\n');

  const q12Lines = data.questions12
    .map((q: any) => `Q${q.num}: ${q.question} -> ${q.answer} (${q.detail})`)
    .join('\n');

  const dqLines = data.dataQuality.issues
    .map((i: any) => `- ${i.title}: ${i.rowsAffected} rows. Fix: ${i.fixApplied}`)
    .join('\n');

  return `DATASET SUMMARY (Zippto Night Owl v1.1, cleaned from 340,249 raw order rows over 16 weeks Aug 3–Nov 22, 2026 IST; launch Sep 28, 2026 = 56 complete nights across 16 night-enabled stores):
- Clean delivered orders (16w): ${s.cleanDeliveredAll}
- Since launch delivered: ${s.cleanDeliveredSinceLaunch} (Night: ${s.nightOrdersSinceLaunch} [${s.nightSharePct}%], Day: ${s.dayOrdersSinceLaunch})
- AOV: Night ₹${s.nightAov}, Day ₹${s.dayAov}
- On-time %: Night ${s.nightOnTimePct}%, Day ${s.dayOnTimePct}%
- Refund rate (% of GMV): Night ${s.nightRefundRatePct}%, Day ${s.dayRefundRatePct}%
- Night repeat rate: ${s.nightRepeatRatePct}% (${s.nightRepeatCustomers} / ${s.nightUniqueCustomers} customers)
- Night pre-store CM/order: ₹${s.nightPreStoreCmPerOrder}
- Night CM/order (56 complete nights, ₹2,060,800 store cost): ₹${s.nightCmPerOrder56} (Total ₹${s.nightTotalCm56})
- Night CM/order (57 dates incl. partial Nov 23 spillover, ₹2,097,600 store cost): ₹${s.nightCmPerOrder57}
- Day CM/order: ₹${s.dayCmPerOrder} (Total ₹${s.dayTotalCm})
- Cost sheet: 22% gross margin on (GMV - discount) + delivery fee; ₹7 packaging; rider cost ₹58 (00-04 IST), ₹42 (22-23 IST), ₹34 (06-21 IST); ₹2,300/store-night fixed cost.

CITY ECONOMICS (SINCE LAUNCH, 56 NIGHTS):
${cityLines}

STORE METRICS (16 NIGHT-ENABLED STORES):
${storeLines}

PROMO CODES (NIGHT vs DAY):
${data.promoBreakdown.map((p: any) => `- ${p.band} ${p.promoCode}: ${p.orders} orders, avgGMV=₹${p.aov}, avgDisc=₹${p.avgDiscount}, preStoreCM=₹${p.preStoreCmPerOrder}`).join('\n')}

EXPERIMENT RANDOMIZATION (SRM):
- free_delivery: ${exp.randomization.treatUsers} users, control: ${exp.randomization.ctrlUsers} users (diff=${exp.randomization.diff}, chi2=${exp.randomization.chiSquare}, p=${exp.randomization.pValue}, PASSED=${exp.randomization.passed})
- Waived fees total: ₹${exp.waivedFeeTotal}, incremental orders: ${exp.incrementalOrders}

EXPERIMENT METRICS (ITT):
${expMetricsLines}

WEEKLY NOVELTY EFFECT (W9 -> W16):
${weekLines}

DATA QUALITY AUDIT:
${dqLines}

12 BUSINESS QUESTIONS:
${q12Lines}

BONUS - DAYTIME SPILLOVER:
- Observational: Night users placed ${b.spillover.observational.nightUsersDayOrdersPerUser} day orders/user vs ${b.spillover.observational.nonNightUsersDayOrdersPerUser} for non-night users (pre-launch: ${b.spillover.observational.nightUsersPreLaunchOrdersPerUser} vs ${b.spillover.observational.nonNightUsersPreLaunchOrdersPerUser}).
- Causal ITT (free_delivery vs control): ${b.spillover.causalItt.treatment} vs ${b.spillover.causalItt.control} day orders/user (+${b.spillover.causalItt.liftPct}%, p=${b.spillover.causalItt.p.toFixed(3)}, NOT significant).

BONUS - 4-WEEK FORECAST (OLS trend + DOW):
- Trend slope: ${b.forecastAll.slopePerWeek} orders/night per week, R²=${b.forecastAll.rSquared}, RMSE=${b.forecastAll.rmse} orders/night
- Next 28 nights total forecast: ${Math.round(b.forecastAll.forecast.reduce((a: number, x: any) => a + x.predicted, 0))} orders`;
}

app.get('/api/analytics', (_req, res) => {
  loadArtifacts();
  if (!cachedAnalytics) {
    res.status(500).json({ error: 'Processed analytics dataset not found.' });
    return;
  }
  res.json(cachedAnalytics);
});

app.get('/api/export/sql', (_req, res) => {
  loadArtifacts();
  if (!cachedSql) {
    res.status(404).send('-- SQL file not found');
    return;
  }
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="zippto_night_owl_analysis.sql"');
  res.send(cachedSql);
});

app.post('/api/chat', async (req, res) => {
  try {
    loadArtifacts();
    if (!cachedAnalytics) {
      res.status(500).json({ error: 'Analytics data unavailable.' });
      return;
    }
    const messages = Array.isArray(req.body?.messages) ? req.body.messages : [];
    const userQuestion = String(req.body?.question || '').trim();
    if (!userQuestion) {
      res.status(400).json({ error: 'Please enter a question about the Zippto dataset.' });
      return;
    }
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'Gemini API key is not configured. Please check Settings > Secrets to enable Ask the Data.',
      });
      return;
    }

    const grounding = buildDataGroundingContext(cachedAnalytics);
    const systemInstruction = `You are a senior data analyst embedded inside the Zippto Night Owl Analytics dashboard.
Answer the user's question strictly using the verified dataset facts below.
Rules:
1. Quote exact numbers (₹, %, counts, p-values, CIs) from the data. Never invent or guess figures that aren't provided.
2. If asked something outside the dataset (e.g., SKU-level items, weather, exact customer addresses), clearly state that those columns are not in the Zippto v1.1 dataset.
3. Be crisp, direct, and executive-ready — lead with the answer, then 2–4 concise supporting points. No filler, no emojis.
4. When relevant, distinguish between 56 complete nights (-₹21.52/order) vs 57 dates incl. partial Nov 23 (-₹22.78/order), and always flag the W9→W16 novelty decay (+36.6% to 0.0%) when discussing the experiment lift.

${grounding}`;

    const historyText = messages
      .slice(-6)
      .map((m: any) => `${m.role === 'user' ? 'User' : 'Analyst'}: ${String(m.content || '').slice(0, 600)}`)
      .join('\n');

    const promptInput = historyText
      ? `Recent conversation:\n${historyText}\n\nLatest question: ${userQuestion}`
      : userQuestion;

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: promptInput,
      system_instruction: systemInstruction,
      generation_config: { thinking_level: 'low' },
      store: false,
    });

    const answer = interaction.output_text?.trim();
    if (!answer) {
      res.status(502).json({ error: 'Received an empty response from the analyst model.' });
      return;
    }

    res.json({ answer });
  } catch (err: any) {
    const status = err?.status || err?.code || 500;
    const msg =
      status === 403 || status === 401
        ? 'API key issue. Check the GEMINI_API_KEY in Settings > Secrets.'
        : status === 429
          ? 'Rate limit reached. Please retry in a moment.'
          : err?.message || 'Unable to query the dataset assistant right now.';
    res.status(status >= 400 && status < 600 ? status : 500).json({ error: msg });
  }
});

async function start() {
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Zippto Night Owl server running on http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
