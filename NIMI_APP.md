# medTimer

medTimer is a privacy-first, local-first medication schedule, dose adherence tracker, and refill reminder for Nimi Desktop and Hosted Web. Track daily schedules grouped by **Morning**, **Afternoon**, **Evening**, and **Bedtime**, log doses as **Taken**, **Skipped**, or **Snoozed** with automatic stock decrement and low-stock refill alerts, review your 30-day adherence heatmap and per-medicine streaks, export printable or CSV summaries for clinician visits, and use an on-device **Local Visit Prep Assistant** to summarize logs, prepare schedule spacing questions, or parse prescription labels into schedule drafts.

## First steps

1. Open medTimer to start immediately in **Guest Preview** with zero sign-in wall. Five realistic starter medications (**Vitamin D3**, **Omega-3 EPA/DHA**, **Iron**, **Cetirizine**, and **Magnesium Glycinate**) with 14 days of adherence history and one active low-stock refill alert let you explore check-ins, refill tracking, and adherence history right away.
2. In **Today's Schedule**, click **Taken**, **Skipped**, or **Snooze** on any scheduled dose. Marking a dose **Taken** records a timestamp, updates your live adherence ring, and automatically decrements remaining pill stock.
3. Open **Medications Cabinet** to add, edit, pause, delete, or restock medications with custom dosage strength, dose quantity, unit, color/icon badge, daily/weekly/interval timing, and refill threshold.
4. Open **Adherence History & Calendar** to inspect your 30-day adherence heatmap, per-medicine streaks, filterable dose table, **Export CSV**, and **Print Doctor Summary**.
5. Click **Local Visit Prep** in the workspace header to open the on-demand on-device AI drawer for **Visit Prep Brief**, **Spacing Check**, or **Parse Label** (with 1-click **Add Medication** directly to your cabinet).

## Models and configuration

AI routing is managed by Nimi Center on your Nimi PC. medTimer never asks for cloud API keys and never connects to an external medical backend.

- **Local Medication & Adherence Prep Assistant (`pharmacist`, required for AI actions, strictly on-device):** Declared with `local_only: true` (`allowed_routes: [local]`). Nimi Runtime enforces that all prompts containing your medication list, dosing times, and adherence history run exclusively on a local text model installed on your Nimi PC and are never transmitted to external cloud LLM providers. If no local model is configured yet, Nimi Center opens with local setup guidance when you run an AI action.

## Privacy, medical disclaimer, and data handling

- **Informational only — not medical advice or diagnosis:** medTimer's adherence summaries, schedule spacing checklists, and parsed label drafts are strictly for personal organization and preparing questions for a qualified clinician or pharmacist. They are **not** medical advice, drug interaction clearance, clinical diagnosis, or dosing instructions. Always verify parsed prescription details against your physical pharmacy label and consult a qualified doctor or pharmacist before changing any medication schedule.
- **Strictly local persistence:** All medications, schedules, dose check-in logs, stock counts, and saved visit prep notes are stored exclusively in browser `localStorage` on this device (`sensitive_data_categories: [health]`, zero external network requests).
- **Portable JSON backup & clinical exports:** Use **Export JSON** and **Import JSON** in the workspace header at any time to back up or transfer your medication records between devices or between Nimi Desktop and Hosted Web. Export your dose log as **CSV** or print a clean **Doctor Summary** from **Adherence History & Calendar**.
- **Safe disconnect handling:** If your Nimi PC connection drops transiently, active AI streams cancel cleanly while all local medications, check-in logs, and drafts remain untouched.

## Known limitations

- **Local text model required for AI assistance:** Because the `pharmacist` slot enforces `local_only: true` to protect personal health schedules, cloud-only models are blocked until a local text model is configured in Nimi Center.
- **Device-local storage:** Records live in browser `localStorage` per origin/device and do not sync automatically across devices; use **Export JSON** / **Import JSON** for manual backups and transfers.
- **In-app schedule reminders rather than Android system alarms:** This local-first desktop and web edition focuses on clear daily check-ins, adherence analytics, refill tracking, and private local AI prep rather than Android-only background alarm notifications or location-based snooze.

## Help and source

- Adapted Nimi fork: https://github.com/nimiplatform/medTimer
- Upstream medTimer project (MIT): https://github.com/Futsch1/medTimer
- Issue tracker and support: [Nimi Issues](https://github.com/nimiplatform/nimi/issues)
