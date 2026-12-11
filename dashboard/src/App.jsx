import { useEffect, useRef, useState } from "react";

const WS_URL = "ws://localhost:8000/ws/can";
const API_URL = "http://localhost:8000";

export default function App() {
  const [connected, setConnected] = useState(false);
  const [paused, setPaused] = useState(false);
  const [idFilter, setIdFilter] = useState("ALL");
  const [statusMsg, setStatusMsg] = useState("");
  const pausedRef = useRef(false);
  pausedRef.current = paused;

  const [ecuState, setEcuState] = useState({
    sensor: { id: "0x200", value: null, age_ms: null },
    engine: { id: "0x100", mode: "UNKNOWN", rpm: null, age_ms: null },
    brake: { id: "0x300", status: "UNKNOWN", brake_force: null, age_ms: null },
  });
  const [frames, setFrames] = useState([]);

  useEffect(() => {
    const ws = new WebSocket(WS_URL);

    ws.onopen = () => setConnected(true);
    ws.onclose = () => setConnected(false);
    ws.onerror = () => setConnected(false);

    ws.onmessage = (event) => {
      const msg = JSON.parse(event.data);
      if (msg.ecu_state) {
        setEcuState(msg.ecu_state);
      }
      if (!pausedRef.current && msg.type === "can_frame" && msg.frame) {
        setFrames((prev) => [msg.frame, ...prev.slice(0, 49)]);
      }
    };

    return () => ws.close();
  }, []);

  async function triggerAction(path, body, label) {
    try {
      const res = await fetch(`${API_URL}${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      setStatusMsg(`${label}: ${JSON.stringify(data)}`);
    } catch (err) {
      setStatusMsg(`Error (${label}): ${err.message}`);
    }
  }

  const filteredFrames =
    idFilter === "ALL"
      ? frames
      : frames.filter((f) => f.can_id?.toLowerCase() === idFilter.toLowerCase());

  const brakeFault = ecuState.brake.status && ecuState.brake.status !== "OK";
  const engineFallback = ecuState.engine.mode === "SAFE_FALLBACK";

  return (
    <div style={{ fontFamily: "system-ui, sans-serif", padding: "24px", maxWidth: "1050px", margin: "0 auto" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
        <div>
          <h1 style={{ margin: 0 }}>ECU Nightmare Lab</h1>
          <p style={{ margin: "4px 0 0", color: "#555" }}>
            Virtual CAN Fault &amp; Recovery Monitor (<code>vcan0</code>)
          </p>
        </div>
        <span
          style={{
            padding: "6px 12px",
            borderRadius: "999px",
            fontWeight: 600,
            background: connected ? "#dcfce7" : "#fee2e2",
            color: connected ? "#166534" : "#991b1b",
          }}
        >
          {connected ? "WS Connected" : "WS Disconnected"}
        </span>
      </div>

      {/* Control Bar */}
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: "10px",
          alignItems: "center",
          padding: "14px",
          border: "1px solid #e2e8f0",
          borderRadius: "10px",
          background: "#f8fafc",
          marginBottom: "20px",
        }}
      >
        <button
          onClick={() => setPaused((p) => !p)}
          style={{ padding: "8px 14px", borderRadius: "8px", border: "1px solid #cbd5e1", cursor: "pointer", fontWeight: 600 }}
        >
          {paused ? "Resume Stream" : "Pause Stream"}
        </button>

        <button
          onClick={() => setFrames([])}
          style={{ padding: "8px 14px", borderRadius: "8px", border: "1px solid #cbd5e1", cursor: "pointer" }}
        >
          Clear Log
        </button>

        <select
          value={idFilter}
          onChange={(e) => setIdFilter(e.target.value)}
          style={{ padding: "8px 12px", borderRadius: "8px", border: "1px solid #cbd5e1" }}
        >
          <option value="ALL">All CAN IDs</option>
          <option value="0x200">Sensor (0x200)</option>
          <option value="0x100">Engine (0x100)</option>
          <option value="0x300">Brake (0x300)</option>
        </select>

        <button
          onClick={() => triggerAction("/api/fault/implausible", { value: 999, count: 3 }, "Implausible Fault")}
          style={{
            padding: "8px 14px",
            borderRadius: "8px",
            border: "none",
            background: "#dc2626",
            color: "#fff",
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          Inject Fault (Sensor=999)
        </button>

        <button
          onClick={() => triggerAction("/api/fault/delayed", { value: 250, count: 3, delay_sec: 0.4 }, "Delayed Fault")}
          style={{
            padding: "8px 14px",
            borderRadius: "8px",
            border: "none",
            background: "#d97706",
            color: "#fff",
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          Inject Delay (0.4s)
        </button>

        <button
          onClick={() => triggerAction("/api/recover/normal", { value: 120, count: 1 }, "Recovery")}
          style={{
            padding: "8px 14px",
            borderRadius: "8px",
            border: "none",
            background: "#16a34a",
            color: "#fff",
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          Send Normal Recovery
        </button>
      </div>

      {statusMsg && (
        <div style={{ marginBottom: "16px", fontSize: "13px", color: "#334155", fontFamily: "monospace" }}>
          {statusMsg}
        </div>
      )}

      {/* ECU Cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "16px", marginBottom: "24px" }}>
        <div style={{ border: "1px solid #ddd", borderRadius: "10px", padding: "16px" }}>
          <div style={{ fontSize: "12px", color: "#666" }}>SENSOR ECU (0x200)</div>
          <div style={{ fontSize: "28px", fontWeight: 700, margin: "8px 0" }}>
            {ecuState.sensor.value ?? "--"}
          </div>
          <div style={{ fontSize: "13px", color: "#444" }}>
            Age: {ecuState.sensor.age_ms != null ? `${ecuState.sensor.age_ms} ms` : "--"}
          </div>
        </div>

        <div
          style={{
            border: "1px solid #ddd",
            borderRadius: "10px",
            padding: "16px",
            background: engineFallback ? "#fffbeb" : "#fff",
          }}
        >
          <div style={{ fontSize: "12px", color: "#666" }}>ENGINE ECU (0x100)</div>
          <div style={{ fontSize: "28px", fontWeight: 700, margin: "8px 0" }}>
            {ecuState.engine.rpm != null ? `${ecuState.engine.rpm} RPM` : "--"}
          </div>
          <div style={{ fontSize: "13px", fontWeight: 600, color: engineFallback ? "#b45309" : "#15803d" }}>
            Mode: {ecuState.engine.mode}
          </div>
        </div>

        <div
          style={{
            border: "1px solid #ddd",
            borderRadius: "10px",
            padding: "16px",
            background: brakeFault ? "#fef2f2" : "#fff",
          }}
        >
          <div style={{ fontSize: "12px", color: "#666" }}>BRAKE ECU (0x300)</div>
          <div style={{ fontSize: "28px", fontWeight: 700, margin: "8px 0" }}>
            {ecuState.brake.brake_force != null ? `${ecuState.brake.brake_force}%` : "--"}
          </div>
          <div style={{ fontSize: "13px", fontWeight: 600, color: brakeFault ? "#b91c1c" : "#15803d" }}>
            Status: {ecuState.brake.status}
          </div>
        </div>
      </div>

      {/* Live CAN Frames */}
      <h2 style={{ fontSize: "18px", marginBottom: "10px" }}>
        Live CAN Bus Stream {paused && <span style={{ color: "#b45309", fontSize: "14px" }}>(PAUSED)</span>}
      </h2>
      <div style={{ border: "1px solid #ddd", borderRadius: "10px", overflow: "hidden" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "14px" }}>
          <thead>
            <tr style={{ background: "#f8fafc", textAlign: "left" }}>
              <th style={{ padding: "10px", borderBottom: "1px solid #e2e8f0" }}>CAN ID</th>
              <th style={{ padding: "10px", borderBottom: "1px solid #e2e8f0" }}>DLC</th>
              <th style={{ padding: "10px", borderBottom: "1px solid #e2e8f0" }}>Payload (Hex)</th>
              <th style={{ padding: "10px", borderBottom: "1px solid #e2e8f0" }}>Decoded</th>
            </tr>
          </thead>
          <tbody>
            {filteredFrames.map((f, idx) => (
              <tr key={`${f.ts}-${idx}`} style={{ borderBottom: "1px solid #f1f5f9" }}>
                <td style={{ padding: "8px 10px", fontFamily: "monospace" }}>{f.can_id}</td>
                <td style={{ padding: "8px 10px" }}>{f.dlc}</td>
                <td style={{ padding: "8px 10px", fontFamily: "monospace" }}>{f.data}</td>
                <td style={{ padding: "8px 10px", fontFamily: "monospace" }}>
                  {JSON.stringify(f.decoded)}
                </td>
              </tr>
            ))}
            {filteredFrames.length === 0 && (
              <tr>
                <td colSpan={4} style={{ padding: "16px", textAlign: "center", color: "#666" }}>
                  {paused ? "Stream paused." : "Waiting for CAN frames on vcan0..."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
