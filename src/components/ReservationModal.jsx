import { useEffect, useMemo, useState } from "react";
import "./../styles/reservationModal.css";

import {
  RACK_TIMEZONE,
  formatDateInTimezone,
  formatTimeInTimezone,
} from "../utils/timezone";

function isEmail(v = "") {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());
}
function isPhone(v = "") {
  const s = v.replace(/[^\d+]/g, "");
  return s.length >= 8;
}

const LENGTH_OPTIONS = [
  { label: "3 hours (180 mins)", minutes: 180, credits: 30 },
  { label: "4 hours (240 mins)", minutes: 240, credits: 30 },
  { label: "8 hours (480 mins)", minutes: 480, credits: 60 },
];

export default function ReservationModal({
  open,
  onClose,
  courseTitle,
  courseSlug,
  startDate,
  onSubmit,
  initialUser,
  allowedRacks = ["1"],
  isDataCenter = false,
  labLabel = "",
  securityLab = "exam",
  displayTimezone = RACK_TIMEZONE,
}) {

const isSecurity = courseSlug === "security-scheduler";
const isSecurityExam = isSecurity && securityLab === "exam";
const isSecurityISE = isSecurity && securityLab === "ise";

const fixedSecurityDuration = isSecurityISE
  ? 120
  : isSecurityExam
  ? 240
  : null;

  const [form, setForm] = useState({
    rack: allowedRacks?.[0] ?? "1", // ✅ NEW
    fullName: "",
    email: "",
    phone: "",
    coupon: "",
    lengthMinutes: 240,
  });

  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);

useEffect(() => {
  if (!open) return;

  setErr("");
  setLoading(false);

  setForm((s) => ({
    ...s,

    rack: allowedRacks?.[0] ?? s.rack ?? "1",

    fullName:
      initialUser?.fullName ||
      s.fullName ||
      "",

    email:
      initialUser?.email ||
      s.email ||
      "",

    phone:
      initialUser?.phone ||
      s.phone ||
      "",

    lengthMinutes:
      fixedSecurityDuration ??
      s.lengthMinutes ??
      240,
  }));
}, [
  open,
  initialUser,
  allowedRacks,
  fixedSecurityDuration,
]);


  const lengthMeta = useMemo(() => {
    return LENGTH_OPTIONS.find((x) => x.minutes === Number(form.lengthMinutes)) || LENGTH_OPTIONS[1];
  }, [form.lengthMinutes]);

const startText = useMemo(() => {
  if (!startDate) return "";

  const date = formatDateInTimezone(
    startDate,
    displayTimezone
  );

  const time = formatTimeInTimezone(
    startDate,
    displayTimezone
  );

  return `${date}, ${time}`;
}, [startDate, displayTimezone]);

  const endDate = useMemo(() => {
    if (!startDate) return null;
    const mins = Number(form.lengthMinutes) || 0;
    return new Date(startDate.getTime() + mins * 60 * 1000);
  }, [startDate, form.lengthMinutes]);

const endText = useMemo(() => {
  if (!endDate) return "";

  const date = formatDateInTimezone(
    endDate,
    displayTimezone
  );

  const time = formatTimeInTimezone(
    endDate,
    displayTimezone
  );

  return `${date}, ${time}`;
}, [endDate, displayTimezone]);


  const submit = async () => {
    setErr("");

    if (!startDate) return setErr("Start time missing. Please select a slot again.");
    if (!isDataCenter && !form.rack) {
    return setErr("Rack is required.");
    }
    if (!form.fullName.trim()) return setErr("Full name is required.");
    if (!isEmail(form.email)) return setErr("Enter a valid email.");
    if (!isPhone(form.phone)) return setErr("Enter a valid phone number.");
    setLoading(true);
    try {
      await onSubmit({
        rack: String(form.rack), // NEW
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        coupon: form.coupon.trim(),
        lengthMinutes: Number(form.lengthMinutes),
      });
      onClose();
    } catch (e) {
      setErr(e?.response?.data?.message || e?.message || "Failed to submit reservation.");
    } finally {
      setLoading(false);
    }
  };

  if (!open) return null;
  return (
    <div className="rmOverlay" role="dialog" aria-modal="true">
      <div className="rmModal">
        <div className="rmTop">
          <div>
            <div className="rmTitle">New Reservation</div>
            <div className="rmSub">{courseTitle}</div>
          </div>
          <button className="rmClose" onClick={onClose} aria-label="Close">×</button>
        </div>

        <div className="rmBody">
          {/* Rack (REQUIRED) */}
       {isDataCenter ? (
  <>
    <label className="rmLabel">Lab</label>

    <input
      className="rmInput"
      value={labLabel}
      readOnly
    />
  </>
) : isSecurityISE ? (
  <>
    <label className="rmLabel">Rack</label>

    <input
      className="rmInput"
      value="ISE Rack"
      readOnly
    />
  </>
) : (
  <>
    <label className="rmLabel">Rack *</label>

    <select
      className="rmInput"
      value={form.rack}
      onChange={(e) =>
        setForm((s) => ({
          ...s,
          rack: e.target.value,
        }))
      }
    >
      {allowedRacks.map((r) => (
        <option key={r} value={r}>
          Rack {r}
        </option>
      ))}
    </select>
  </>
)}
          <div className="rmRow2">
            <div>
              <label className="rmLabel">
                  Start — Your Time
             </label>

             <input
          className="rmInput"
            value={startText}
          readOnly
              />

     <div className="rmHint">
       Time Zone: <b>{displayTimezone}</b>
        </div>
            </div>
            <div>
     <label className="rmLabel">Length *</label>

      {isSecurityExam ? (
      <>
    <input
      className="rmInput"
      value="4 hours (240 mins)"
      readOnly
    />

    <div className="rmHint">
      Price: <b>30 credits</b>
    </div>
     </>
    ) : isSecurityISE ? (
  <>
    <input
      className="rmInput"
      value="2 hours (120 mins)"
      readOnly
    />

    <div className="rmHint">
      Price: <b>20 credits</b>
    </div>
  </>
) : (
  <>
    <select
      className="rmInput"
      value={form.lengthMinutes}
      onChange={(e) =>
        setForm((s) => ({
          ...s,
          lengthMinutes: Number(e.target.value),
        }))
      }
    >
      {LENGTH_OPTIONS.map((o) => (
        <option key={o.minutes} value={o.minutes}>
          {o.label}
        </option>
      ))}
    </select>

    <div className="rmHint">
      Price: <b>{lengthMeta.credits} credits</b>
    </div>
  </>
)}


</div>
          </div>
          <div className="rmRow1">
           <label className="rmLabel">
          End — Your Time (auto)
        </label>

         <input
        className="rmInput"
          value={endText}
           readOnly
             />
          </div>

          <label className="rmLabel">Full name *</label>
          <input
            className="rmInput"
            value={form.fullName}
            onChange={(e) => setForm((s) => ({ ...s, fullName: e.target.value }))}
            placeholder="Your name"
          />
          <div className="rmRow2">
            <div>
              <label className="rmLabel">Email *</label>
              <input
                className="rmInput"
                value={form.email}
                onChange={(e) => setForm((s) => ({ ...s, email: e.target.value }))}
                placeholder="you@email.com"
              />
            </div>
            <div>
              <label className="rmLabel">Phone *</label>
              <input
                className="rmInput"
                value={form.phone}
                onChange={(e) => setForm((s) => ({ ...s, phone: e.target.value }))}
                placeholder="e.g. 9840..."
              />
            </div>
          </div>
          <label className="rmLabel">Coupon code (optional)</label>
          <input
            className="rmInput"
            value={form.coupon}
            onChange={(e) => setForm((s) => ({ ...s, coupon: e.target.value }))}
            placeholder="COUPON2026"
          />
          {err && <div className="rmErr">{err}</div>}
          <div className="rmActions">
            <button className="rmBtn ghost" onClick={onClose} disabled={loading}>
              Cancel
            </button>
            <button className="rmBtn" onClick={submit} disabled={loading}>
              {loading ? "Submitting..." : "Create reservation"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
