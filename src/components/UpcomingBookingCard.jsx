import { useState } from "react";
import RescheduleBookingModal from "./RescheduleBookingModal";
import { cancelBooking } from "../services/bookingApi";
import "../styles/upcomingBookingCard.css";

import {
  RACK_TIMEZONE,
  formatDateInTimezone,
  formatTimeRangeInTimezone,
  parseIstBookingDate,
} from "../utils/timezone";

export default function UpcomingBookingCard({
  booking,
  onSuccess,
  displayTimezone = RACK_TIMEZONE,
}) {

  const [showReschedule, setShowReschedule] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState("");

  // Professional cancel modal
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const [cancelSuccess, setCancelSuccess] = useState("");
  const [creditsRestored, setCreditsRestored] = useState(0);

  if (!booking) {
    return (
      <div className="ubCompactEmpty">
        You don't have any upcoming lab bookings.
      </div>
    );
  }

 const start = parseIstBookingDate(
  booking.startTime
);

  const now = new Date();

  const diff = start
  ? start.getTime() - now.getTime()
  : 0;

  const hoursUntilStart =
    diff / (1000 * 60 * 60);

  const isSecurity =
    booking.course === "security-scheduler";

  // Security / ISE = 12h cancellation
  // Other courses = 24h cancellation
  const cancellationCutoffHours =
    isSecurity ? 12 : 24;

  const canCancel =
    ["RESERVED", "ACTIVE"].includes(
      booking.status
    ) &&
    hoursUntilStart >= cancellationCutoffHours;

  // All courses = 24h reschedule cutoff
  const canReschedule =
    ["RESERVED", "ACTIVE"].includes(
      booking.status
    ) &&
    hoursUntilStart >= 24;


    const localDateLabel =
  formatDateInTimezone(
    booking.startTime,
    displayTimezone
  );

const localTimeLabel =
  formatTimeRangeInTimezone(
    booking.startTime,
    booking.endTime,
    displayTimezone
  );

const istTimeLabel =
  formatTimeRangeInTimezone(
    booking.startTime,
    booking.endTime,
    RACK_TIMEZONE
  );

  const handleCancel = async () => {
    if (!canCancel || cancelling) {
      return;
    }

    try {
      setCancelling(true);
      setCancelError("");
      setCancelSuccess("");
      setCreditsRestored(0);

      // KEEP EXISTING WORKING BACKEND CALL
      const result = await cancelBooking(
        booking.id,
        "Cancelled by student"
      );

      const restored =
        Number(result?.creditsRestored) || 0;

      setCreditsRestored(restored);

      setCancelSuccess(
        restored > 0
          ? `Booking cancelled successfully. ${restored} credits restored.`
          : "Booking cancelled successfully."
      );

    } catch (err) {
      console.error(
        "Cancel booking error:",
        err
      );

      setCancelError(
        err?.response?.data?.message ||
        "Unable to cancel this booking."
      );

    } finally {
      setCancelling(false);
    }
  };

  const closeSuccessModal = async () => {
    setShowCancelConfirm(false);
    setCancelSuccess("");
    setCancelError("");
    setCreditsRestored(0);

    // Refresh bookings/calendar only after user closes success modal
    if (onSuccess) {
      await onSuccess();
    }
  };

  const closeCancelModal = () => {
    if (cancelling) return;

    setShowCancelConfirm(false);
    setCancelError("");
    setCancelSuccess("");
    setCreditsRestored(0);
  };

  return (
    <>
      <div className="ubCompactCard">

        <div className="ubCompactDetails">

          <div className="ubCompactItem">
            <span>Course</span>
            <strong>
              {booking.courseTitle}
            </strong>
          </div>

          <div className="ubCompactItem">
            <span>Rack</span>
            <strong>
              {booking.rackLabel}
            </strong>
          </div>

          <div className="ubCompactItem ubCompactDate">
            <span>Date</span>
           <strong>
           {localDateLabel || booking.dateLabel}
           </strong>
          </div>

          <div className="ubCompactItem">
              <span>Your Time</span>

             <strong>
            {localTimeLabel || booking.timeLabel}
           </strong>

             <small
          style={{
           display: "block",
           marginTop: "3px",
            color: "#64748b",
            fontSize: "11px",
            }}
          >
          {displayTimezone}
        </small>
         </div>

          <div className="ubCompactItem">
            <span>Duration</span>
            <strong>
              {booking.durationLabel}
            </strong>
          </div>

        </div>

        <div className="ubCompactRight">

          <span className="ubCompactStatus">
            {booking.status}
          </span>

          <div className="ubCompactActions">

            {canReschedule && (
              <button
                type="button"
                className="ubCompactReschedule"
                onClick={() =>
                  setShowReschedule(true)
                }
              >
                Reschedule
              </button>
            )}

            {canCancel && (
              <button
                type="button"
                className="ubCompactCancel"
                onClick={() => {
                  setCancelError("");
                  setCancelSuccess("");
                  setCreditsRestored(0);
                  setShowCancelConfirm(true);
                }}
                disabled={cancelling}
              >
                {cancelling
                  ? "Cancelling..."
                  : "Cancel"}
              </button>
            )}

          </div>

        </div>

      </div>

      {cancelError && !showCancelConfirm && (
        <div className="ubCompactError">
          {cancelError}
        </div>
      )}

      {/* PROFESSIONAL CANCEL MODAL */}
      {showCancelConfirm && (
        <div
          className="ubCancelOverlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ubCancelTitle"
        >
          <div className="ubCancelModal">

            {!cancelSuccess ? (
              <>
                <div className="ubCancelIcon">
                  !
                </div>

                <h3 id="ubCancelTitle">
                  Cancel Booking?
                </h3>

                <p className="ubCancelText">
                  Are you sure you want to cancel this booking?
                </p>

                <div className="ubCancelBookingInfo">

                   <div>
  <span>Date</span>
  <strong>
    {localDateLabel || booking.dateLabel}
  </strong>
</div>

<div>
  <span>Your Time</span>
  <strong>
    {localTimeLabel || booking.timeLabel}
  </strong>

  <small
    style={{
      display: "block",
      marginTop: "3px",
      color: "#64748b",
      fontSize: "11px",
    }}
  >
    {displayTimezone}
  </small>
</div>

<div>
  <span>IST Reference</span>
  <strong>
    {istTimeLabel}
  </strong>
</div>

                  <div>
                    <span>Rack</span>
                    <strong>
                      {booking.rackLabel}
                    </strong>
                  </div>

                </div>

                <p className="ubCancelNote">
                  Eligible credits will be restored to your account.
                </p>

                {cancelError && (
                  <div className="ubCompactError ubCancelError">
                    {cancelError}
                  </div>
                )}

                <div className="ubCancelActions">

                  <button
                    type="button"
                    className="ubCancelKeep"
                    onClick={closeCancelModal}
                    disabled={cancelling}
                  >
                    Keep Booking
                  </button>

                  <button
                    type="button"
                    className="ubCancelConfirm"
                    onClick={handleCancel}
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
                <div className="ubCancelSuccessIcon">
                  ✓
                </div>

                <h3 id="ubCancelTitle">
                  Booking Cancelled
                </h3>

                <p className="ubCancelSuccessText">
                  Your booking has been cancelled successfully.
                </p>

                {creditsRestored > 0 && (
                  <div className="ubCreditsRestored">
                    <strong>
                      {creditsRestored} credits
                    </strong>
                    <span>
                      restored to your account
                    </span>
                  </div>
                )}

                <div className="ubCancelActions ubCancelSuccessActions">
                  <button
                    type="button"
                    className="ubCancelDone"
                    onClick={closeSuccessModal}
                  >
                    Done
                  </button>
                </div>
              </>
            )}

          </div>
        </div>
      )}

      {showReschedule && (
        <RescheduleBookingModal
          open={showReschedule}
          booking={booking}
          displayTimezone={displayTimezone}
          onClose={() =>
            setShowReschedule(false)
          }
          onSuccess={async () => {
            setShowReschedule(false);

            if (onSuccess) {
              await onSuccess();
            }
          }}
        />
      )}

    </>
  );
}