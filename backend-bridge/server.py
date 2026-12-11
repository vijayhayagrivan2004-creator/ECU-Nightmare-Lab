import asyncio
import json
import time
from typing import Set

import can
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI(title="ECU Nightmare Lab Bridge")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

clients: Set[WebSocket] = set()
latest_state = {
    "sensor": {"id": "0x200", "value": None, "last_seen_ms": None},
    "engine": {"id": "0x100", "mode": "UNKNOWN", "rpm": None, "last_seen_ms": None},
    "brake": {"id": "0x300", "status": "UNKNOWN", "brake_force": None, "last_seen_ms": None},
}


def decode_frame(msg: can.Message) -> dict:
    now = time.time()
    hex_id = hex(msg.arbitration_id)
    payload_hex = msg.data.hex().upper()
    decoded = {"raw_hex": payload_hex}

    if msg.arbitration_id == 0x200 and len(msg.data) >= 2:
        val = int.from_bytes(msg.data[0:2], byteorder="big", signed=False)
        decoded = {"node": "SensorECU", "sensor_value": val}
        latest_state["sensor"] = {"id": "0x200", "value": val, "last_ts": now}

    elif msg.arbitration_id == 0x100 and len(msg.data) >= 3:
        mode = "SAFE_FALLBACK" if msg.data[0] == 1 else "NORMAL"
        rpm = int.from_bytes(msg.data[1:3], byteorder="big", signed=False)
        decoded = {"node": "EngineECU", "mode": mode, "rpm": rpm}
        latest_state["engine"] = {"id": "0x100", "mode": mode, "rpm": rpm, "last_ts": now}

    elif msg.arbitration_id == 0x300 and len(msg.data) >= 2:
        status_map = {0: "OK", 1: "STALE_SIGNAL", 2: "IMPLAUSIBLE_VAL"}
        status = status_map.get(msg.data[0], f"CODE_{msg.data[0]}")
        force = msg.data[1]
        decoded = {"node": "BrakeECU", "status": status, "brake_force": force}
        latest_state["brake"] = {
            "id": "0x300",
            "status": status,
            "brake_force": force,
            "last_ts": now,
        }

    return {
        "ts": now,
        "can_id": hex_id,
        "dlc": msg.dlc,
        "data": payload_hex,
        "decoded": decoded,
    }


def snapshot_with_ages() -> dict:
    now = time.time()
    out = {}
    for key, item in latest_state.items():
        copy_item = {k: v for k, v in item.items() if k != "last_ts"}
        if "last_ts" in item:
            copy_item["age_ms"] = int((now - item["last_ts"]) * 1000)
        else:
            copy_item["age_ms"] = None
        out[key] = copy_item
    return out


async def can_reader_loop(loop: asyncio.AbstractEventLoop):
    bus = can.interface.Bus(channel="vcan0", interface="socketcan")
    reader = can.AsyncBufferedReader()
    notifier = can.Notifier(bus, [reader], loop=loop)

    try:
        while True:
            msg = await reader.get_message()
            event = {
                "type": "can_frame",
                "frame": decode_frame(msg),
                "ecu_state": snapshot_with_ages(),
            }
            dead = []
            payload = json.dumps(event)
            for ws in list(clients):
                try:
                    await ws.send_text(payload)
                except Exception:
                    dead.append(ws)
            for ws in dead:
                clients.discard(ws)
    finally:
        notifier.stop()
        bus.shutdown()


@app.on_event("startup")
async def on_startup():
    loop = asyncio.get_running_loop()
    app.state.can_task = asyncio.create_task(can_reader_loop(loop))


@app.on_event("shutdown")
async def on_shutdown():
    task = getattr(app.state, "can_task", None)
    if task:
        task.cancel()


@app.get("/health")
async def health():
    return {"status": "ok", "ecu_state": snapshot_with_ages()}


@app.websocket("/ws/can")
async def ws_can(websocket: WebSocket):
    await websocket.accept()
    clients.add(websocket)
    try:
        await websocket.send_text(
            json.dumps({"type": "snapshot", "ecu_state": snapshot_with_ages()})
        )
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        clients.discard(websocket)
