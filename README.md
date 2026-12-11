# ECU Nightmare Lab

Virtual Automotive Fault Laboratory built with C++, SocketCAN, Python (FastAPI/WebSockets), and React.

## Structure
- `ecu-nodes/` — C++ ECU nodes (`sensor_ecu`, `engine_ecu`, `brake_ecu`) communicating over `vcan0`
- `fault-injector/` — Packet drop, delay, and fault simulation scripts
- `backend-bridge/` — FastAPI + WebSocket bridge streaming CAN frames and fault/recovery controls
- `dashboard/` — React (Vite) live monitoring & fault/recovery dashboard
- `scripts/` — Helper scripts (`setup_vcan.sh`)
