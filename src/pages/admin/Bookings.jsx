import { useEffect, useState } from "react";
import { getBookings, cancelAdminBooking } from "../../services/adminApi";
import "../../styles/bookings.css";

export default function Bookings() {
const [rows, setRows] = useState([]);
const [loading, setLoading] = useState(true);
const [cancelBookingRow, setCancelBookingRow] = useState(null);
const [cancelling, setCancelling] = useState(false);
const [cancelError, setCancelError] = useState("");
const [cancelSuccess, setCancelSuccess] = useState("");

  useEffect(() => {
    loadBookings();
  }, []);

  const loadBookings = async () => {
    try {
      setLoading(true);
      const res = await getBookings();
          console.log(res.data);
      setRows(res.data);
    } catch (error) {
      console.error("Error loading bookings:", error);
    } finally {
      setLoading(false);
    }
  };

  const formatDateTime = (dateTime) => {
    const date = new Date(dateTime);
    return date.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

//   const formatDateTime = (dateTime) => {
//   return new Date(dateTime).toLocaleString("en-IN", {
//     timeZone: "Asia/Kolkata",
//     day: "numeric",
//     month: "short",
//     year: "numeric",
//     hour: "numeric",
//     minute: "2-digit",
//     hour12: true,
//   });
// };

const getCourseTitle = (course) => {
  const courseMap = {
    "dc-scheduler": "CCIE Data Center",
    "security-scheduler": "CCIE Security",
    "ei-scheduler": "CCIE Enterprise Infrastructure",
    "wireless-scheduler": "CCIE Wireless",
  };

  return courseMap[course] || course;
};


const handleAdminCancel = async () => {
  if (!cancelBookingRow || cancelling) return;

  try {
    setCancelling(true);
    setCancelError("");
    setCancelSuccess("");

    const res = await cancelAdminBooking(
      cancelBookingRow.id,
      "Cancelled by admin"
    );

    setCancelSuccess(
      res?.data?.creditsRestored
        ? `Booking cancelled successfully. ${res.data.creditsRestored} credits restored.`
        : "Booking cancelled successfully."
    );

  } catch (err) {
    console.error("Admin cancel booking error:", err);

    setCancelError(
      err?.response?.data?.message ||
      "Unable to cancel this booking."
    );

  } finally {
    setCancelling(false);
  }
};

const closeAdminCancelModal = async () => {
  setCancelBookingRow(null);
  setCancelError("");
  setCancelSuccess("");

  await loadBookings();
};

  return (
    <div className="bookings-container">
      <div className="bookings-header">
        <h1 className="bookings-title">Bookings</h1>
        <div className="bookings-count">
          <span className="count-label">Total Bookings:</span>
          <span className="count-value">{rows.length}</span>
        </div>
      </div>

      {loading ? (
        <div className="loading-spinner">
          <div className="spinner"></div>
          <p>Loading bookings...</p>
        </div>
      ) : (
        <div className="table-wrapper">
          <table className="bookings-table">
            <thead>
              <tr>
             <th>Student</th>
              <th>Course</th>
             <th>Lab / Rack</th>
             <th>Start</th>
              <th>End</th>
               <th>Status</th>
             <th>Actions</th>
           </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                 <td colSpan="7" className="no-data">
                    No bookings found
                  </td>
                </tr>
              ) : (
                rows.map(b => (
                  <tr key={b.id}>
                    <td data-label="User">
                      <div className="user-cell">
                        <span className="user-avatar">
                          {b.userEmail.charAt(0).toUpperCase()}
                        </span>
                        <span className="user-email">{b.userEmail}</span>
                      </div>
                    </td>
                    <td data-label="Course">
                    <span className="course-badge">
                    {getCourseTitle(b.course)}
                   </span>
                    </td>
                 <td data-label="Lab / Rack">
                {b.course === "dc-scheduler" ? (
                  <div>
              <div className="rack-badge">
               Lab: {b.labTopic || "Data Center Lab"}
             </div>

             <div style={{ marginTop: "4px", fontSize: "12px", opacity: 0.7 }}>
              Internal Rack: {b.rack}
             </div>
              </div>
              ) : (
             <span className="rack-badge">
            Rack {b.rack}
          </span>
            )}
            </td>
                    <td data-label="Start">
                      <div className="datetime-cell">
                        <span className="datetime-icon">📅</span>
                        <span>{formatDateTime(b.startTime)}</span>
                      </div>
                    </td>
                    <td data-label="End">
                      <div className="datetime-cell">
                        <span className="datetime-icon">🏁</span>
                        <span>{formatDateTime(b.endTime)}</span>
                      </div>
                    </td>
                    <td data-label="Status">
                      <span className={`status-badge status-${b.status.toLowerCase()}`}>
                        {b.status}
                      </span>
                    </td>
                <td data-label="Actions">
                    {["RESERVED", "ACTIVE"].includes(
                      String(b.status || "").toUpperCase()
                     ) ? (
                     <button
                     type="button"
                    className="admin-cancel-booking-btn"
                   onClick={() => {
                   setCancelError("");
                  setCancelSuccess("");
                   setCancelBookingRow(b);
                   }}
                   >
                    Cancel
                </button>
                  ) : (
                <span className="admin-no-action">—</span>
                 )}
            </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
           )}

      {cancelBookingRow && (
        <div className="adminCancelOverlay">
          <div className="adminCancelModal">

            {!cancelSuccess ? (
              <>
                <div className="adminCancelIcon">!</div>

                <h3>Cancel Booking?</h3>

                <p>
                  Are you sure you want to cancel this student's booking?
                </p>

                <div className="adminCancelInfo">

                  <div>
                    <span>Student</span>
                    <strong>
                      {cancelBookingRow.userEmail}
                    </strong>
                  </div>

                  <div>
                    <span>Course</span>
                    <strong>
                      {getCourseTitle(cancelBookingRow.course)}
                    </strong>
                  </div>

                  <div>
                    <span>Start</span>
                    <strong>
                      {formatDateTime(cancelBookingRow.startTime)}
                    </strong>
                  </div>

                  <div>
                    <span>Rack</span>
                    <strong>
                      {cancelBookingRow.course === "dc-scheduler"
                        ? `Lab: ${cancelBookingRow.labTopic || "Data Center Lab"}`
                        : `Rack ${cancelBookingRow.rack}`}
                    </strong>
                  </div>

                </div>

                <p className="adminCancelNote">
                  The booking will be cancelled and eligible credits
                  will be restored to the student.
                </p>

                {cancelError && (
                  <div className="adminCancelError">
                    {cancelError}
                  </div>
                )}

                <div className="adminCancelActions">

                  <button
                    type="button"
                    className="adminCancelKeep"
                    onClick={() => {
                      if (!cancelling) {
                        setCancelBookingRow(null);
                        setCancelError("");
                        setCancelSuccess("");
                      }
                    }}
                    disabled={cancelling}
                  >
                    Keep Booking
                  </button>

                  <button
                    type="button"
                    className="adminCancelConfirm"
                    onClick={handleAdminCancel}
                    disabled={cancelling}
                  >
                    {cancelling
                      ? "Cancelling..."
                      : "Cancel Booking"}
                  </button>

                </div>
              </>
            ) : (
              <>
                <div className="adminCancelSuccessIcon">
                  ✓
                </div>

                <h3>Booking Cancelled</h3>

                <p className="adminCancelSuccessText">
                  {cancelSuccess}
                </p>

                <div className="adminCancelActions adminCancelDoneWrap">
                  <button
                    type="button"
                    className="adminCancelDone"
                    onClick={closeAdminCancelModal}
                  >
                    Done
                  </button>
                </div>
              </>
            )}

          </div>
        </div>
      )}

    </div>
  );
}