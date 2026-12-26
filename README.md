> **Independent Nimi adaptation** of [Futsch1/medTimer](https://github.com/Futsch1/medTimer)
>
> Nimi maintains this unofficial fork. No upstream endorsement is implied. [Report issues with this version to Nimi](https://github.com/nimiplatform/nimi/issues).
>
> Upstream maintainers are welcome to take over the integration. We honor requests to remove it even when the license allows continued use. [Adaptation policy](https://github.com/nimiplatform/nimi/blob/main/OPEN_SOURCE_ADAPTATIONS.md) · [ecosystem@nimi.ai](mailto:ecosystem@nimi.ai)

# medTimer (Nimi Local-First Edition)

Privacy-first medication schedule, dose adherence tracker, refill reminder, and optional local or cloud AI visit prep assistant, adapted from [`Futsch1/medTimer`](https://github.com/Futsch1/medTimer) (MIT License).

## Key Features

- **Today's Schedule & Dose Check-In:** Grouped into Morning, Afternoon, Evening, and Bedtime with 1-click **Taken**, **Skipped**, and **Snooze** actions, action timestamps, live adherence % ring, low-stock refill badges, and ad-hoc extra dose logging.
- **Medications Cabinet:** Full CRUD with dosage strength, dose quantity & unit, custom color/icon badge, daily/weekly/interval schedules, tag filtering, current stock tracking with automatic decrement on **Taken**, and refill thresholds with quick restock.
- **Adherence History & Calendar:** Interactive 30-day adherence heatmap, per-medicine adherence % and streaks, filterable dose table, RFC 4180 CSV export, and printable Doctor Summary view.
- **Local JSON Backup:** Fail-closed JSON backup export & import directly from browser `localStorage`.
- **Visit Prep** uses the `pharmacist` slot in Nimi Center. A local selection stays local. Cloud requests require confirmation for each brief, spacing check or label.
  - **Visit Prep Brief:** Summarizes adherence history, streaks, skipped trends, and low-stock refills into a structured clinician discussion brief.
  - **Spacing Check:** Surfaces timing & spacing questions to review with a doctor or pharmacist, paired with an explicit non-diagnostic disclaimer.
  - **Prescription Label Parser:** Converts pasted prescription or supplement label text into a validated, editable Medication Schedule draft with 1-click **Add Medication**.

## Development

```bash
pnpm install
pnpm run sync
pnpm run test:app
pnpm run build
pnpm run build:web
pnpm run check
pnpm run pack
```

## License

MIT License — see [LICENSE](./LICENSE). Upstream project by Florian Fetz (`Futsch1/medTimer`).
