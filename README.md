# MachinePulse AI — Predictive Maintenance, Digital Twin & OEE Command Center

**Live Demo:** `[ADD_VERCEL_URL_HERE]`

MachinePulse AI is an industrial SCADA-style Predictive Maintenance, Real-Time OEE Telemetry, Automated Triage, and AI Root-Cause Copilot platform purpose-built for Indian MSME manufacturing shop floors.

---

## 1. Chosen Vertical

**Industries** — *Smart Manufacturing, Industrial Optimization & MSME Predictive Maintenance*

---

## 2. Identified Problem

Small and mid-sized manufacturing enterprises (MSMEs) operate critical high-value machinery—5-axis CNC centers, rotary screw compressors, hydraulic presses, induction drives, injection molders, and process chillers—yet most lack affordable real-time condition monitoring:

- **Unplanned Downtime Shocks:** A single unexpected bearing seizure or hydraulic failure halts production lines at **₹9,500–₹24,000/hour**, eroding thin MSME operating margins.
- **Reactive Fire-Fighting:** Maintenance teams discover failures *after* scrap defects or catastrophic breakdowns occur, turning 2-hour preventive repairs into 12–24 hour unplanned shutdowns.
- **Siloed Telemetry & Slow Triage:** Even when sensor logs exist, operators lack automated Z-score anomaly detection, spare-part reservation, SLA routing, and safe Lockout/Tagout (LOTO) repair checklists.

---

## 3. Proposed Solution

MachinePulse AI unifies plant-floor monitoring and maintenance execution into four tightly coupled pillars:

1. **Real-Time Digital Twin & Fault Simulator:** Starts with a focused 2-machine presentation floor (`CNC-01` & `HYD-03`)—plus **Add Machine**, **Scan This Laptop/Device**, and **Upload CSV**—running at 1 Hz (or `2.5x` Guided Demo speed) with interactive `bearing_wear`, `thermal_overload`, and `phase_imbalance` fault injection.
2. **Deterministic Industrial Anomaly, OEE & RUL Engine:** Pure TypeScript engineering math computing rolling Z-scores, status classification (`Healthy`, `Watch`, `Critical`), non-linear Remaining Useful Life (`rulHours`), live OEE, and INR (`₹`) downtime loss prevented.
3. **Automated Work-Order Triage & Spare-Parts ROI Engine:** Auto-generates and escalates SLA-backed maintenance tickets (`Critical: 2h`, `Watch: 12h`), routes them to specialized teams, reserves matching storeroom spare parts, and quantifies verified Net Plant Savings & ROI Multiplier in `₹`.
4. **AI Root-Cause & LOTO SOP Copilot (with Deterministic Edge Fallback):** Secure server-side `/api/copilot` route chaining Google Gemini (`gemini-2.5-flash`) → Groq (`llama-3.3-70b-versatile`) → a deterministic `copilotFallback` knowledge engine, delivering LOTO safety warnings, 5-step interactive technician SOP checklists, and a live Shift Engineer Chat assistant.

---

## 4. Approach & Decision-Making Logic

### A. Rolling Z-Score Anomaly Detection
For every incoming `TelemetryPoint` across 4 physical channels (**Vibration mm/s RMS**, **Core Temperature °C**, **Motor Current A**, **Shaft Speed RPM**):

- Computes rolling mean ($\mu$) and standard deviation ($\sigma$) over the recent 20-sample window, anchored by baseline tolerance floors so short histories or slow drifts never mask anomalies:
  $$Z_{\text{sensor}} = w_{\text{sensor}} \cdot \max\left(\frac{|x - \mu|}{\max(\sigma, \sigma_{\text{floor}})}, \frac{|x - x_{\text{base}}|}{\sigma_{\text{floor}}}\right)$$
- **Composite Z-Score:** $Z_{\text{composite}} = \max(Z_{\text{vib}}, Z_{\text{temp}}, Z_{\text{curr}}, Z_{\text{rpm}})$
- **Status Classification:**
  - `healthy`: $Z_{\text{composite}} < 2.0$ and all sensors within $\le 15\%$ baseline drift
  - `watch`: $2.0 \le Z_{\text{composite}} < 3.5$ or $> 15\%$ drift from baseline
  - `critical`: $Z_{\text{composite}} \ge 3.5$, $> 30\%$ drift, or hard thermal/vibration breach ($\ge 85\,^\circ\text{C}$ or $\ge 6.0\,\text{mm/s}$)

### B. Live OEE & Non-Linear RUL Model
- **OEE Formula:**
  $$\text{Overall OEE (\%)} = \frac{\text{Availability} \times \text{Performance} \times \text{Quality}}{10000}$$
  - *Performance* degrades under RPM/Current drift; *Quality* degrades under Vibration spikes; *Availability* degrades during Watch/Critical states.
- **Remaining Useful Life (RUL):** Decays non-linearly from `720–1200 hrs` (Healthy) → `18–96 hrs` (Watch) → `1–16 hrs` (Critical).

### C. Financial Downtime Loss Prevented (`₹`)
$$\text{Loss Prevented (₹)} = (\text{Unplanned Catastrophic Hrs} - \text{Planned PM Hrs}) \times \text{Hourly Downtime Cost (₹)}$$

### D. Automated SLA Routing & Multi-Provider AI Architecture

```text
+-------------------------------------------------------------------------+
|               Digital Twin (1 Hz / 2.5x) & CSV Sensor Parser            |
|      [Vibration mm/s]  [Core Temp °C]  [Motor Current A]  [RPM]         |
+------------------------------------+------------------------------------+
                                     |
                                     v
+-------------------------------------------------------------------------+
|         Deterministic Math Engine (src/lib/engine/anomalyEngine.ts)     |
|  Rolling 20-pt Z-Score  ->  Status (Healthy/Watch/Critical)  ->  OEE/RUL|
+------------------+----------------------------------+-------------------+
                   |                                  |
                   v                                  v
+----------------------------------+  +-----------------------------------+
|  Triage Engine (triageEngine.ts) |  |   POST /api/copilot (10s Timeout) |
|  • Vibration -> Mech Team (Bearing|  |   1. Gemini REST (GEMINI_API_KEY) |
|  • Temp -> HVAC Team (Coolant Vlv)|  |   2. Groq API (GROQ_API_KEY)      |
|  • Current -> Elec Team (IGBT)   |  |   3. Edge Fallback Engine         |
|  • Critical: 2h SLA | Watch: 12h |  |      (copilotFallback.ts)         |
+------------------+---------------+  +-----------------+-----------------+
                   |                                    |
                   v                                    v
+-------------------------------------------------------------------------+
|      FleetContext: Spare Parts Stock Deduction & Verified ₹ ROI         |
+-------------------------------------------------------------------------+
```

---

## 5. Technology Stack

- **Framework:** Next.js 16 (App Router, Turbopack) & React 19
- **Language:** TypeScript (strict mode)
- **Styling & Icons:** Tailwind CSS v4 & `lucide-react`
- **Telemetry Visualization:** `recharts` (synchronized multi-series `AreaChart` streams with threshold `ReferenceLine`s)
- **AI Backend:** Native `fetch` Route Handler (`POST /api/copilot`) with Google Gemini API, Groq API, and deterministic offline Edge Fallback
- **Deployment Target:** Vercel (zero heavy binary dependencies, repo size `< 1 MB` source)

---

## 6. Working Methodology & 60-Second Judge Quick-Start Guide

1. Click **"Launch Judge Demo"** in the top header bar.
   - Automatically resets the floor, starts the Digital Twin at **2.5x speed**, injects a **Bearing Wear** fault on `CNC-01`, and opens the **4-Step Judge Walkthrough Bar**.
2. **Step 1 — Live Telemetry:** Watch the `CNC-01` Vibration (`mm/s`) and Composite Z-Score Recharts streams climb past `2.0σ` (Watch) and `3.5σ` (Critical) in real time.
3. **Step 2 — Work Orders:** Jump to **Work Orders** via the walkthrough bar or sidebar badge. Observe the auto-generated `Critical` ticket (`SLA: 2h`, `Mechanical Reliability Team`, `SKF Deep Groove Bearing`) and click **Dispatch Team & Reserve Part**.
4. **Step 3 — AI Copilot:** Jump to **AI Copilot** and click **Run AI Root-Cause Diagnosis** to generate the root-cause analysis, LOTO Safety Lockout warning, and 5-step interactive SOP checklist. Check off all 5 steps and click **Mark SOP Complete & Resolve Machine**. Also test the 3 **Shift Engineer AI Chat** quick-prompt chips.
5. **Step 4 — Spare Parts & ROI:** Open **Spare Parts & ROI** to verify storeroom stock deduction, `Cumulative Downtime Loss Prevented (₹)`, `Preventive Spare Parts Cost (₹)`, and `Net Plant Savings & ROI Multiplier`.
6. **Bonus — Sensor CSV Ingestion:** Click **Upload Sensor CSV** in the header, choose **Load Sample Fault CSV** (or **Download Sample**), and apply a 25-row scored dataset directly to any machine.

---

## 7. Assumptions & Limitations

- **Simulated & CSV Telemetry:** Starter baseline profiles (`CNC-01`, `HYD-03`) and INR downtime rates are modeled after typical Indian MSME machining and stamping equipment rather than live OPC-UA/MQTT PLC hardware streams; additional machines can be added dynamically via **Add Machine**, **Upload CSV**, or local host scanning.
- **CSV Schema:** Uploaded CSVs must include headers `timestamp,vibrationRms,temperatureC,currentA,rpm` (case-insensitive).
- **Client-Session Persistence:** Fleet state, work orders, and spare-part inventory reset on full page reload (`Reset` restores factory baseline); a production rollout would persist telemetry to TimescaleDB/Postgres and connect via an edge MQTT broker.
- **AI Fallback Mode:** Without `GEMINI_API_KEY` or `GROQ_API_KEY` configured in `.env.local`, `/api/copilot` seamlessly serves deterministic `Edge Rule Engine (Offline Safe)` diagnostics so demos never fail offline or hit rate limits.

---

## 8. Local Setup & Environment Variables

```bash
# 1. Clone the repository
git clone <YOUR_REPO_URL>
cd machinepulse-ai

# 2. Install dependencies
npm install

# 3. (Optional) Configure LLM API keys in .env.local (never commit .env.local)
cp .env.example .env.local
# Add GEMINI_API_KEY=... or GROQ_API_KEY=... (optional — Edge Fallback works out of the box)

# 4. Run development server
npm run dev

# 5. Run production lint & build check
npm run lint
npm run build
```

Open [http://localhost:3000](http://localhost:3000) in your browser.
