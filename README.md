# CPU Scheduling Algorithm Simulator

An interactive, glassmorphic web-based **CPU Scheduling Algorithm Simulator** built for our **Operating Systems Final Lab Project**. It lets you simulate, visualize, and compare classic CPU scheduling algorithms in real time with Light and Dark mode support.

**Live Demo:** https://shaddhow.github.io/CPU-Scheduling-Simulator/

## Supported Algorithms

1. **FCFS** — First Come, First Served (Non-Preemptive)
2. **SJF** — Shortest Job First (Non-Preemptive)
3. **SRTF** — Shortest Remaining Time First (Preemptive)
4. **Priority** — Priority Scheduling (Non-Preemptive, lower number = higher priority)
5. **Priority (P)** — Preemptive Priority Scheduling
6. **Round Robin** — Configurable Time Quantum (`q`)
7. **HRRN** — Highest Response Ratio Next (Non-Preemptive)
8. **MLFQ** — Multilevel Feedback Queue (2/4/8 ms quanta, 20 ms aging)

## Features

- **Interactive Gantt Chart:** Visual timeline with color-coded process blocks, idle gap detection, and custom tooltips (Start, Finish, Duration) on hover *and* keyboard focus.
- **Playback:** Step through the timeline block by block with the **Play / Pause** control.
- **Execution Order:** Clear step-by-step execution sequence (`P1 → P2 → IDLE → ...`).
- **Real-Time Metrics:** Average Waiting Time, Average Turnaround Time, Average Response Time, CPU Utilization (`%`), Context Switches, and Throughput.
- **Process Editor & Quick Presets:** Add/remove/edit processes directly, randomize workloads, or load built-in demos (**Balanced**, **Convoy Effect**, **Idle Gap**).
- **Results Table:** Complete per-process breakdown (`Arrival`, `Burst`, `Priority`, `Finish`, `Turnaround`, `Waiting`, `Response`) with averages.
- **Algorithm Comparison:** Side-by-side comparison across all 8 algorithms by **Waiting Time** and **Turnaround Time**, highlighting the lowest (best) result.
- **Export & Share:** Download the current result table as CSV, or copy a shareable URL that restores processes, algorithm, and quantum.
- **Persistence:** Processes, selected algorithm, quantum, and theme are saved in `localStorage`.
- **Light & Dark Theme:** Automatic system theme detection with a manual toggle.
- **Accessible:** Keyboard-focusable Gantt blocks, a focus-trapped guide dialog, ARIA live regions, and reduced-motion support.

## File Structure

| File | Purpose |
| --- | --- |
| `index.html` | Markup, styles, and the UI shell |
| `sim.js` | Scheduling engine (works in the browser and in Node) |
| `app.js` | UI logic: editor, Gantt chart, metrics, playback, export, sharing |
| `sim.test.js` | Engine test suite |

## How to Run

No installation or build step is required.

- **Direct:** Open `index.html` in any modern web browser.
- **Local Server:**
  ```bash
  python -m http.server 8000
  ```
  Then open `http://localhost:8000`.

## Tests

The scheduling engine has a Node test suite with known examples plus randomized checks of the event-driven preemptive engine against a one-unit reference simulator:

```bash
node sim.test.js
```

## Contributors

- **Rahik Sultana** (`@rahik-sultana`)
- **Mahabub Shaddha**
