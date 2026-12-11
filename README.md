<img width="1350" height="694" alt="Screenshot 2026-12-11 131808" src="https://github.com/user-attachments/assets/df4e99ef-ad01-4c19-b54b-4b4b2faeaaae" />
# ECU Nightmare Lab

Virtual Automotive Fault Laboratory built with C++, SocketCAN, Python (FastAPI/WebSockets), and React.

## Structure
- `ecu-nodes/` — C++ ECU nodes (`sensor_ecu`, `engine_ecu`, `brake_ecu`) communicating over `vcan0`
- `fault-injector/` — Packet drop, delay, and fault simulation scripts
- `backend-bridge/` — FastAPI + WebSocket bridge streaming CAN frames and fault/recovery controls
- `dashboard/` — React (Vite) live monitoring & fault/recovery dashboard
- `scripts/` — Helper scripts (`setup_vcan.sh`)
