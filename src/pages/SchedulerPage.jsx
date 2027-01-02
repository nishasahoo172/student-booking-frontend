import { useEffect, useMemo, useState, useCallback } from "react";
import { useLocation, useParams, useNavigate } from "react-router-dom";
import api from "../services/api";
import { COURSES } from "../data/courses";
import ReservationModal from "../components/ReservationModal";
import MiniMonth from "../components/MiniMonth";
import "../styles/schedulerCalendar.css";
import { createBooking } from "../services/bookingApi";
 import UpcomingBookingCard from "../components/UpcomingBookingCard";
 import "../styles/schedulerPage.css";
import {
  getBrowserTimezone,
  getSupportedTimezones,
} from "../utils/timezone";
 
// show + at every hour
const SLOT_STEP_HOURS = 1;
 
// ---------------- date helpers ----------------
function startOfWeek(d) {
  const x = new Date(d);
  const day = x.getDay(); // 0 Sun
  x.setDate(x.getDate() - day);
  x.setHours(0, 0, 0, 0);
  return x;
}
function addDays(d, n) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}
function fmtRange(weekStart) {
  const a = weekStart.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  const b = addDays(weekStart, 6).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  return `${a} – ${b}`;
}
function ymd(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const da = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${da}`;
}
function labelHour(h) {
  if (h === 0) return "Midnight";
  if (h === 12) return "Noon";
  if (h < 12) return `${h}am`;
  return `${h - 12}pm`;
}

function parseMySQLDateTime(val) {
  if (!val) return null;

  if (String(val).includes("T")) {
    return new Date(val);
  }

  return new Date(
    String(val).replace(" ", "T")
  );
}
// SAFE parser for MySQL DATETIME ("YYYY-MM-DD HH:MM:SS")
// function parseMySQLDateTime(val) {
//   if (!val) return null;
//   if (String(val).includes("T")) return new Date(val);
//   return new Date(String(val).replace(" ", "T"));
// }

// function parseMySQLDateTime(val) {
//   if (!val) return null;

//   if (String(val).includes("T")) {
//     return new Date(val);
//   }

//   return new Date(
//     String(val).replace(" ", "T") 
//   );
// }


// Format date range labels using parsed dates
function formatRangeLabel(startVal, endVal) {
  const s = parseMySQLDateTime(startVal);
  const e = parseMySQLDateTime(endVal);
  if (!s || !e) return "";
  const opts = { hour: "numeric", minute: "2-digit", hour12: true };
  return `${s.toLocaleTimeString(undefined, opts)} – ${e.toLocaleTimeString(undefined, opts)}`;
}
// normalize backend busy events -> ensure {start,end,status,bookingId,userId,rack}
function normalizeEvents(raw = []) {
  return (raw || [])
    .map((x) => ({
      start: x.start || x.startTime,
      end: x.end || x.endTime,
      status: x.status || "busy",
      bookingId: x.id || x.bookingId,
      userId: x.userId,
      rack: x.rack,
      vendor: x.vendor,
      course: x.course,
    }))
    .filter((x) => x.start && x.end);
}
// ✅ busy lookup per hour (click blocking)
// IMPORTANT: use parseMySQLDateTime, NOT new Date()
function buildBusyLookup(events = []) {
  const map = {};
  for (const e of events) {
    const s = parseMySQLDateTime(e.start);
    const en = parseMySQLDateTime(e.end);
    if (!s || !en) continue;
 
    const cur = new Date(s);
    cur.setMinutes(0, 0, 0);
 
    while (cur < en) {
      map[`${ymd(cur)}|${cur.getHours()}`] = true;
      cur.setHours(cur.getHours() + 1);
    }
  }
  return map;
}
// marks for MiniMonth
function buildDayMarks(events = []) {
  const marks = {};
  for (const ev of events) {
    const s = parseMySQLDateTime(ev.start);
    if (!s) continue;
    marks[ymd(s)] = "busy";
  }
  return marks;
}
// convert event time -> grid row line (header is row 1)
function rowLineFromDate(dt) {
  const h = dt.getHours();
  const m = dt.getMinutes();
  return h + (m > 0 ? m / 60 : 0);
}
function startRowLine(dt) {
  return 2 + Math.floor(rowLineFromDate(dt));
}
function endRowLine(dt) {
  const h = dt.getHours();
  const m = dt.getMinutes();
  const endH = m > 0 ? h + 1 : h;
  return 2 + endH;
}
 
export default function SchedulerPage() {
const { slug, lab } = useParams();
  const location = useLocation();
const navigate = useNavigate();

  const DC_LABS = {
  aci: {
    label: "ACI",
    rack: "1",
  },
  ndfc: {
    label: "NDFC",
    rack: "2",
  },
  ucs: {
    label: "UCS",
    rack: "3",
  },
};

const isDataCenter = slug === "dc-scheduler";

const dcLab = isDataCenter
  ? DC_LABS[(lab || "").toLowerCase()]
  : null;

  const isSecurity = slug === "security-scheduler";

const SECURITY_LABS = {
  exam: {
    label: "Security Exam Lab",
    rackLabel: "Rack",
    durationMinutes: 240,
  },

  ise: {
    label: "ISE Lab",
    rackLabel: "ISE Rack",
    durationMinutes: 120,
  },

  other: {
    label: "Other Labs",
    rackLabel: "Rack",
    durationMinutes: null,
  },
};

const [securityLab, setSecurityLab] = useState("exam");

const securityLabMeta = isSecurity
  ? SECURITY_LABS[securityLab]
  : null;
 
  const courseMeta = useMemo(() => {
    const s = (slug || "").toLowerCase();
    return COURSES.find((x) => (x.slug || "").toLowerCase() === s) || null;
  }, [slug]);
 
  // ✅ logged-in user (auto-fill modal)
  const user = useMemo(() => {
    try {
      return JSON.parse(localStorage.getItem("user") || "null");
    } catch {
      return null;
    }
  }, []);
 
  // ✅ selected rack (future-ready)
const [selectedRack, setSelectedRack] = useState("1");
const [availableRacks, setAvailableRacks] = useState(["1"]);

const effectiveRack =
  isDataCenter && dcLab
    ? dcLab.rack
    : selectedRack;

const [focusDate, setFocusDate] = useState(() => new Date());
const [view, setView] = useState("week");

const browserTimezone =
  useMemo(
    () => getBrowserTimezone(),
    []
  );

const supportedTimezones =
  useMemo(
    () => getSupportedTimezones(),
    []
  );

const [
  displayTimezone,
  setDisplayTimezone,
] = useState(
  () => getBrowserTimezone()
);

const [timezoneSearch, setTimezoneSearch] =
  useState("My Local Time");

const [busyEvents, setBusyEvents] = useState([]);

const [upcomingBookings, setUpcomingBookings] = useState([]);
const [loadingUpcoming, setLoadingUpcoming] = useState(true);

const events = useMemo(() => {
   console.log("CALENDAR EVENTS:", normalizeEvents(busyEvents));
  const now = new Date();
 
  return normalizeEvents(busyEvents).filter((ev) => {
    const end = parseMySQLDateTime(ev.end);
    return end && end >= now;   // ⬅️ hide past bookings
  });
}, [busyEvents]);
 
  const busyLookup = useMemo(() => buildBusyLookup(events), [events]);
  const miniMarks = useMemo(() => buildDayMarks(events), [events]);
 
  const [modalOpen, setModalOpen] = useState(false);
  const [slotStart, setSlotStart] = useState(null);
 const [uiError, setUiError] = useState("");
 const [accessDenied, setAccessDenied] = useState(null);
 
  const weekStart = useMemo(() => startOfWeek(focusDate), [focusDate]);
 
  const days = useMemo(() => {
    if (view === "day") return [focusDate];
    return Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  }, [view, focusDate, weekStart]);
 
  const hours = useMemo(() => Array.from({ length: 24 }, (_, i) => i), []);

  const SECURITY_EXAM_SLOTS = [
  { startHour: 0, endHour: 4, label: "12am – 4am" },
  { startHour: 4, endHour: 8, label: "4am – 8am" },
  { startHour: 8, endHour: 12, label: "8am – 12pm" },
  { startHour: 12, endHour: 16, label: "12pm – 4pm" },
  { startHour: 16, endHour: 20, label: "4pm – 8pm" },
  { startHour: 20, endHour: 24, label: "8pm – 12am" },
];

const SECURITY_ISE_SLOTS = [
  { startHour: 0, endHour: 2, label: "12am – 2am" },
  { startHour: 2, endHour: 4, label: "2am – 4am" },
  { startHour: 4, endHour: 6, label: "4am – 6am" },
  { startHour: 6, endHour: 8, label: "6am – 8am" },
  { startHour: 8, endHour: 10, label: "8am – 10am" },
  { startHour: 10, endHour: 12, label: "10am – 12pm" },
  { startHour: 12, endHour: 14, label: "12pm – 2pm" },
  { startHour: 14, endHour: 16, label: "2pm – 4pm" },
  { startHour: 16, endHour: 18, label: "4pm – 6pm" },
  { startHour: 18, endHour: 20, label: "6pm – 8pm" },
  { startHour: 20, endHour: 22, label: "8pm – 10pm" },
  { startHour: 22, endHour: 24, label: "10pm – 12am" },
];

const securitySlots =
  securityLab === "ise"
    ? SECURITY_ISE_SLOTS
    : SECURITY_EXAM_SLOTS;
 
  // ✅ load busy with rack filter
 const loadBusy = useCallback(async () => {
  if (!courseMeta) return;

  const start = new Date(view === "day" ? focusDate : weekStart);
  const end = view === "day" ? addDays(focusDate, 1) : addDays(weekStart, 7);

  try {

    const res = await api.get("/scheduler/busy", {
     params: {
     vendor: courseMeta.vendor,
     course: courseMeta.slug,
     rack: effectiveRack,

    ...(isSecurity && securityLab === "exam"
    ? { labTopic: "SECURITY_EXAM" }
    : {}),

   ...(isSecurity && securityLab === "ise"
    ? { labTopic: "ISE" }
    : {}),

   start: start.toLocaleString("sv-SE").replace(" ", "T"),
   end: end.toLocaleString("sv-SE").replace(" ", "T"),
   },
    });

    const raw =
      res.data?.events ||
      res.data?.busy ||
      res.data?.busyEvents ||
      [];

    setBusyEvents(raw);

    setAvailableRacks(
      (res.data?.racks || ["1"]).map(String)
    );

  } catch (e) {

    console.error("[busy:load] failed", e);

    if (
      e?.response?.status === 403 &&
      e?.response?.data?.code === "COURSE_ACCESS_DENIED"
    ) {

      setAccessDenied({
        title: e.response.data.title,
        message: e.response.data.message,
        description: e.response.data.description,
      });

      return;
    }

    setBusyEvents([]);
  }

}, [
  courseMeta,
  weekStart,
  focusDate,
  view,
  effectiveRack,
  isSecurity,
  securityLab,
]);


const loadUpcomingBookings = useCallback(async () => {
  if (!courseMeta) return;

  try {
 const { data } = await api.get("/bookings/bookings");

    const rows = Array.isArray(data)
      ? data
      : [];

    const now = new Date();

    const filtered = rows
      .filter((booking) => {
        const status = String(
          booking.status || ""
        ).toUpperCase();

        if (
          !["RESERVED", "ACTIVE"].includes(
            status
          )
        ) {
          return false;
        }

        if (
          booking.course !==
          courseMeta.slug
        ) {
          return false;
        }

        const end =
          parseMySQLDateTime(
            booking.endTime
          );

        if (!end || end <= now) {
          return false;
        }

        const topic = String(
          booking.labTopic || ""
        )
          .trim()
          .toUpperCase();

        // =========================
        // DATA CENTER
        // =========================
        if (
          isDataCenter &&
          dcLab
        ) {
          return (
            topic ===
            dcLab.label.toUpperCase()
          );
        }

        // =========================
        // SECURITY
        // =========================
        if (isSecurity) {
          if (securityLab === "exam") {
            return (
              topic ===
                "SECURITY_EXAM" ||
              topic === ""
            );
          }

          if (securityLab === "ise") {
            return topic === "ISE";
          }

          if (securityLab === "other") {
            return false;
          }
        }

        return true;
      })
      .sort((a, b) => {
        return (
          parseMySQLDateTime(
            a.startTime
          ) -
          parseMySQLDateTime(
            b.startTime
          )
        );
      })
      .map((booking) => {
        const start =
          parseMySQLDateTime(
            booking.startTime
          );

        const end =
          parseMySQLDateTime(
            booking.endTime
          );

        const durationHours =
          Math.round(
            (end - start) /
              (1000 * 60 * 60)
          );

        const dateLabel =
          start.toLocaleDateString(
            "en-IN",
            {
              weekday: "long",
              day: "numeric",
              month: "short",
              year: "numeric",
            }
          );

        const timeLabel =
          `${start.toLocaleTimeString(
            "en-IN",
            {
              hour: "numeric",
              minute: "2-digit",
              hour12: true,
            }
          )} - ${end.toLocaleTimeString(
            "en-IN",
            {
              hour: "numeric",
              minute: "2-digit",
              hour12: true,
            }
          )}`;

        const topic = String(
          booking.labTopic || ""
        )
          .trim()
          .toUpperCase();

        let rackLabel =
          `Rack ${booking.rack}`;

        if (isDataCenter) {
          rackLabel =
            booking.labTopic ||
            rackLabel;
        }

        if (
          isSecurity &&
          topic === "ISE"
        ) {
          rackLabel = "ISE Rack";
        }

        return {
          ...booking,

          courseTitle:
            courseMeta.title,

          rackLabel,

          dateLabel,

          timeLabel,

          durationLabel:
            `${durationHours} Hours`,
        };
      });

    console.log(
      "Upcoming Bookings:",
      filtered
    );

    setUpcomingBookings(filtered);

  } catch (err) {
    console.error(
      "[upcomingBookings]",
      err
    );

    setUpcomingBookings([]);

  } finally {
    setLoadingUpcoming(false);
  }

}, [
  courseMeta,
  isDataCenter,
  dcLab,
  isSecurity,
  securityLab,
]);

useEffect(() => {

  if (!courseMeta) return;

  const initializeScheduler = async () => {

    try {

      // Step 1: Verify course access
      await api.get("/scheduler/access", {
        params: {
          vendor: courseMeta.vendor,
          course: courseMeta.slug,
        },
      });

      // Step 2: Access granted → load calendar
setAccessDenied(null);

await loadBusy();

await loadUpcomingBookings();

    } catch (e) {

      if (
        e?.response?.status === 403 &&
        e?.response?.data?.code === "COURSE_ACCESS_DENIED"
      ) {

        setAccessDenied({
          title: e.response.data.title,
          message: e.response.data.message,
          description: e.response.data.description,
        });

        return;
      }

      console.error("[scheduler:init]", e);

    }

  };

  initializeScheduler();

}, [
  courseMeta,
  loadBusy,
  loadUpcomingBookings
]);

  if (!courseMeta) {
    return (
      <div className="scPage">
        <div className="scHeader">
          
          <h1 className="scTitle">Course not found</h1>
          <div className="scCrumb">{location.pathname}</div>
        </div>
      </div>
    );
  }


  
 
const clickCell = (day, hour) => {
  const key = `${ymd(day)}|${hour}`;
  if (busyLookup[key]) return;
 
  const start = new Date(day);
  start.setHours(hour, 0, 0, 0);
 
  // ✅ BLOCK PAST TIME (NO BACKEND CALL)
  if (start < new Date()) {
    setUiError("You cannot book a past time slot. Please select a future slot.");
    return;
  }
 
  setUiError("");
  setSlotStart(start);
  setModalOpen(true);
};
 
  // const submitReservation = async ({ rack, fullName, email, phone, coupon, lengthMinutes }) => {
  //   if (!slotStart) throw new Error("Slot start missing.");
 
    // const payload = {
    //   vendor: courseMeta.vendor,
    //   course: courseMeta.slug,
    //   rack: String(rack || selectedRack),
    //   start: slotStart.toISOString(), // backend MUST convert before inserting
    //   lengthMinutes: Number(lengthMinutes),
    //   fullName,
    //   email,
    //   phone,
    //   coupon,
    // };
 
 const submitReservation = async ({ rack, phone, lengthMinutes }) => {
  if (!slotStart) {
    throw new Error("Slot start missing.");
  }
 
const payload = {
  vendor: courseMeta.vendor,
  course: courseMeta.slug,

  rack: String(
    isDataCenter && dcLab
      ? dcLab.rack
      : rack || selectedRack
  ),

...(isDataCenter && dcLab
  ? { labTopic: dcLab.label }
  : isSecurity && securityLab === "exam"
  ? { labTopic: "SECURITY_EXAM" }
  : isSecurity && securityLab === "ise"
  ? { labTopic: "ISE" }
  : {}),

  startISO: slotStart
    .toLocaleString("sv-SE")
    .replace(" ", "T"),

  timeZone: displayTimezone,
  lengthMinutes: Number(lengthMinutes),
};
 
const data = await createBooking(payload);

await loadBusy();
await loadUpcomingBookings();

setModalOpen(false);

return data;
};
  // ✅ group events by day using parseMySQLDateTime
  const eventsByDay = useMemo(() => {
    const map = new Map();
    for (const d of days) map.set(ymd(d), []);
 
    for (const ev of events) {
      const s = parseMySQLDateTime(ev.start);
      if (!s) continue;
      const key = ymd(s);
      if (map.has(key)) map.get(key).push(ev);
    }
 
    for (const [k, arr] of map.entries()) {
      arr.sort((a, b) => parseMySQLDateTime(a.start) - parseMySQLDateTime(b.start));
      map.set(k, arr);
    }
    return map;
  }, [days, events]);
 
const gridCols = useMemo(
  () =>
    `${isSecurity ? "130px" : "var(--timeColWidth)"} repeat(${days.length}, 1fr)`,
  [days.length, isSecurity]
);
 
  return (
  <div className="scPage">

    <div className="scHeader">

    <h1 className="scTitle">Scheduler</h1>

      {/* <div className="rackGuideTitleWrap">
        <h2 className="rackGuideTitle">
          Rack Access Guide
        </h2>

        <a
          href="YOUR_DRIVE_LINK_HERE"
          target="_blank"
          rel="noreferrer"
          className="rackGuideLink"
        >
          View Rack Access Instructions →
        </a>
      </div> */}

      {/* <h1 className="scTitle">Scheduler</h1> */}

<div className="scCrumb">
  {isDataCenter && dcLab
    ? `${courseMeta.title} / ${dcLab.label} / Calendar`
    : `${courseMeta.title} / Calendar`}
</div>

  
    </div>

  

     <div className="scShell">
     <div className="scCard">

    {!loadingUpcoming && (
  <div
    style={{
      display: "grid",
      gap: "10px",
      marginBottom: "20px",
    }}
  >
    {upcomingBookings.length > 0 && (
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "8px",
          marginBottom: "4px",
        }}
      >
        <strong
          style={{
            fontSize: "18px",
          }}
        >
          📅 Upcoming Labs
        </strong>

        <span
          style={{
            fontSize: "13px",
            color: "#64748b",
          }}
        >
          ({upcomingBookings.length})
        </span>
      </div>
    )}

    {upcomingBookings.length === 0 ? (
      <UpcomingBookingCard
      booking={null}
      displayTimezone={displayTimezone}
        onSuccess={async () => {
          await loadUpcomingBookings();
          await loadBusy();
        }}
      />
    ) : (
      upcomingBookings.map((booking) => (
       <UpcomingBookingCard
       key={booking.id}
      booking={booking}
      displayTimezone={displayTimezone}
      onSuccess={async () => {
            await loadUpcomingBookings();
            await loadBusy();
          }}
        />
      ))
    )}
  </div>
)}

         <div className="scToolbar">

  {/* TOP ROW */}
  <div className="scToolbarTop">

    <div className="scLeftTools">
      <button
        className="scNavBtn"
        onClick={() =>
          setFocusDate(
            addDays(
              focusDate,
              view === "day" ? -1 : -7
            )
          )
        }
      >
        ‹
      </button>

      <button
        className="scNavBtn"
        onClick={() =>
          setFocusDate(
            addDays(
              focusDate,
              view === "day" ? 1 : 7
            )
          )
        }
      >
        ›
      </button>

      <button
        className="scTodayBtn"
        onClick={() => setFocusDate(new Date())}
      >
        today
      </button>
    </div>

    <div className="scRange">
      {view === "day"
        ? focusDate.toLocaleDateString(
            undefined,
            {
              month: "long",
              day: "numeric",
              year: "numeric",
            }
          )
        : fmtRange(weekStart)}
    </div>

    <div className="scViewToggle">
      <button
        className={view === "week" ? "active" : ""}
        onClick={() => setView("week")}
      >
        week
      </button>

      <button
        className={view === "day" ? "active" : ""}
        onClick={() => setView("day")}
      >
        day
      </button>
    </div>

  </div>


  {/* FILTER ROW */}
  <div className="scToolbarFilters">

    {isDataCenter && dcLab ? (
      <div className="scRackSelector">
        <label>Lab:</label>

        <select
          value={(lab || "").toLowerCase()}
          onChange={(e) => {
            const selectedLab = e.target.value;

            navigate(
              `/dc-scheduler/${selectedLab}/calendar`
            );
          }}
        >
          <option value="aci">ACI</option>
          <option value="ndfc">NDFC</option>
          <option value="ucs">UCS</option>
        </select>
      </div>

    ) : isSecurity ? (
      <>
        <div className="scRackSelector">
          <label>Lab:</label>

          <select
            value={securityLab}
            onChange={(e) =>
              setSecurityLab(e.target.value)
            }
          >
            <option value="exam">CCIE Security</option>
            <option value="ise">ISE Lab</option>
            <option value="other">Other Labs</option>
          </select>
        </div>

        {securityLab === "exam" && (
          <div className="scRackSelector">
            <label>Rack:</label>

            <select
              value={selectedRack}
              onChange={(e) =>
                setSelectedRack(e.target.value)
              }
            >
              {availableRacks.map((rack) => (
                <option key={rack} value={rack}>
                  Rack {rack}
                </option>
              ))}
            </select>
          </div>
        )}

        {securityLab === "ise" && (
          <div className="scRackSelector">
            <label>ISE Rack:</label>

            <select value="ise" disabled>
              <option value="ise">
                ISE Rack
              </option>
            </select>
          </div>
        )}
      </>

    ) : (
      <div className="scRackSelector">
        <label>Rack:</label>

        <select
          value={selectedRack}
          onChange={(e) =>
            setSelectedRack(e.target.value)
          }
        >
          {availableRacks.map((rack) => (
            <option key={rack} value={rack}>
              Rack {rack}
            </option>
          ))}
        </select>
      </div>
    )}


<div className="scTimezoneSelector">
      <label>Time Zone:</label>

      <div className="scTimezoneInputWrap">
        <input
          type="text"
          list="timezone-options"
          value={timezoneSearch}
          onFocus={(e) => {
            e.target.select();
          }}
          onChange={(e) => {
            const value = e.target.value;

            setTimezoneSearch(value);

            if (value === "My Local Time") {
              setDisplayTimezone(browserTimezone);
              return;
            }

            if (supportedTimezones.includes(value)) {
              setDisplayTimezone(value);
            }
          }}
          onBlur={() => {
            if (displayTimezone === browserTimezone) {
              setTimezoneSearch("My Local Time");
            } else {
              setTimezoneSearch(displayTimezone);
            }
          }}
          placeholder="Search time zone..."
        />
      </div>

      <small className="scTimezoneHint">
     Search worldwide time zones
    </small>

      <datalist id="timezone-options">
        <option value="My Local Time" />

        {supportedTimezones
          .filter(
            (timezone) =>
              timezone !== browserTimezone
          )
          .map((timezone) => (
            <option
              key={timezone}
              value={timezone}
            />
          ))}
      </datalist>
    </div>

  </div>

</div>

          


          

          <div className="scGridWrap">
            <div className="scGrid" style={{ gridTemplateColumns: gridCols }}>
              <div className="scHeadCell" />
              {days.map((d) => (
                <div className="scHeadCell" key={ymd(d)}>
                  {d.toLocaleDateString(undefined, { weekday: "short", month: "numeric", day: "numeric" })}
                </div>
              ))}

              {isSecurity ? (
  securityLab === "other" ? (
    <div
      style={{
        gridColumn: `1 / ${days.length + 2}`,
        padding: "40px 20px",
        textAlign: "center",
      }}
    >
      <h3 style={{ marginBottom: "8px" }}>
        Other Labs
      </h3>

      <p style={{ margin: 0, color: "#666" }}>
        No lab resources are available yet.
      </p>

      <p style={{ margin: "6px 0 0", color: "#888" }}>
        Booking will be enabled once the rack configuration is available.
      </p>
    </div>
  ) : (
    securitySlots.map((slot) => (
      <div key={slot.label} style={{ display: "contents" }}>
        <div className="scTimeCell">
          {slot.label}
        </div>

        {days.map((d) => {
          const start = new Date(d);
          start.setHours(slot.startHour, 0, 0, 0);

          const end = new Date(d);

          if (slot.endHour === 24) {
            end.setDate(end.getDate() + 1);
            end.setHours(0, 0, 0, 0);
          } else {
            end.setHours(slot.endHour, 0, 0, 0);
          }

          const busy = events.some((ev) => {
            const evStart = parseMySQLDateTime(ev.start);
            const evEnd = parseMySQLDateTime(ev.end);

            if (!evStart || !evEnd) return false;

            return evStart < end && evEnd > start;
          });

          const key = `${ymd(d)}|${slot.startHour}`;

          return (
            <div
              key={key}
              className={`scCell ${busy ? "isBusy" : "isFree"}`}
              onClick={() =>
                !busy && clickCell(d, slot.startHour)
              }
              title={busy ? "Busy" : "Click to reserve"}
            >
              {!busy && (
                <button
                  type="button"
                  className="scPlus"
                  onClick={(e) => {
                    e.stopPropagation();
                    clickCell(d, slot.startHour);
                  }}
                  aria-label="Create reservation"
                >
                  +
                </button>
              )}
            </div>
          );
        })}
      </div>
    ))
  )

) : (
  hours.map((h) => (
    <div key={h} style={{ display: "contents" }}>
      <div className="scTimeCell">
        {labelHour(h)}
      </div>

      {days.map((d) => {
        const key = `${ymd(d)}|${h}`;
        const busy = !!busyLookup[key];
        const showPlus =
          !busy && h % SLOT_STEP_HOURS === 0;

        return (
          <div
            key={key}
            className={`scCell ${busy ? "isBusy" : "isFree"}`}
            onClick={() => !busy && clickCell(d, h)}
            title={busy ? "Busy" : "Click to reserve"}
          >
            {showPlus && (
              <button
                type="button"
                className="scPlus"
                onClick={(e) => {
                  e.stopPropagation();
                  clickCell(d, h);
                }}
                aria-label="Create reservation"
              >
                +
              </button>
            )}
          </div>
        );
      })}
     </div>
      ))
   )} 
        
 
      <div
            className="scOverlayLayer"
            aria-hidden="true"
            style={{ gridTemplateColumns: gridCols }}
           >
            {securityLab !== "other" &&
           days.map((d, dayIndex) => {
            const list = eventsByDay.get(ymd(d)) || [];
           const col = 2 + dayIndex;

           return list.map((ev) => {
           const s = parseMySQLDateTime(ev.start);
           const e = parseMySQLDateTime(ev.end);

            if (!s || !e) return null;

           let r1;
           let r2;
   
           if (isSecurity) {
          const matchedSlotIndex = securitySlots.findIndex((slot) => {
            const slotStart = new Date(d);
            slotStart.setHours(slot.startHour, 0, 0, 0);

            const slotEnd = new Date(d);

            if (slot.endHour === 24) {
              slotEnd.setDate(slotEnd.getDate() + 1);
              slotEnd.setHours(0, 0, 0, 0);
            } else {
              slotEnd.setHours(slot.endHour, 0, 0, 0);
            }

            return s < slotEnd && e > slotStart;
          });

          if (matchedSlotIndex === -1) {
            return null;
          }

          // row 1 = header, so first booking row starts at row 2
          r1 = 2 + matchedSlotIndex;
          r2 = r1 + 1;
           } else {
          // Keep existing hourly behavior for all other courses
          r1 = startRowLine(s);
          r2 = endRowLine(e);
           }

          return (
          <div
            key={`${ev.bookingId || ev.start}-${ev.end}-${col}`}
            className="scEventBlock scEventBusy"
            style={{
              gridColumn: `${col} / ${col + 1}`,
              gridRow: `${r1} / ${r2}`,
            }}
            title={formatRangeLabel(ev.start, ev.end)}
          >
            <div className="scEventTime">
              {formatRangeLabel(ev.start, ev.end)}
            </div>
          </div>
         );
          });
         })}
      </div>

            </div>
          </div>
        </div>
 
        <div className="scSide">
          <MiniMonth value={focusDate} onChange={(d) => setFocusDate(d)} marks={miniMarks} />
        </div>
      </div>
 
<ReservationModal
  open={modalOpen}
  onClose={() => setModalOpen(false)}
  courseTitle={courseMeta.title}
  courseSlug={courseMeta.slug}
  startDate={slotStart}
  onSubmit={submitReservation}
  initialUser={user}
  allowedRacks={availableRacks}
  selectedRack={
  isSecurity && securityLab === "ise"
    ? undefined
    : effectiveRack
  }
  isDataCenter={isDataCenter}
  labLabel={dcLab?.label || ""}
  securityLab={securityLab}
  displayTimezone={displayTimezone}
/>
 
</div>
  );
}