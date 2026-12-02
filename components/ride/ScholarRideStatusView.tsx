import type { ScholarRideView } from '@/lib/ride-link';
import LiveRideMap from '@/components/ride/LiveRideMap';

/**
 * The Scholar variant of /ride/<token> (audience 'parent'). Presentational only: it renders a
 * ScholarRideView (lib/ride-link.ts), which by construction holds the student's first name, the
 * driver's first name and photo, the vehicle and plate, street-level addresses and the stage
 * timeline — and no last name, no phone number, no house number and no price. The stages move
 * as the driver works the trip, and — since Phil's Dec 2, 2026 ruling, which supersedes the
 * Dec 1 stage-board-only decision — the parent's page also carries the LIVE MAP while the
 * ride is underway: the vehicle's real, driver-reported position, never a drawn guess.
 */

function headline(view: ScholarRideView): string {
  const who = view.driverFirstName ?? 'Your driver';
  const child = view.studentFirstName ?? 'your child';
  switch (view.status) {
    case 'assigned':
      return `${who} will pick up ${child}`;
    case 'on_the_way':
      return `${who} is on the way`;
    case 'arrived':
      return `${who} has arrived`;
    case 'in_progress':
      return `${child}'s ride is in progress`;
    case 'completed':
      return `${child}'s ride is complete`;
    case 'cancelled':
      return `This ride was cancelled`;
  }
}

export default function ScholarRideStatusView({ view }: { view: ScholarRideView }) {
  const currentStage = view.stages.reduce((acc, s, i) => (s.done ? i : acc), -1);
  return (
    <div data-testid="ride-scholar" data-status={view.status}>
      <p className="eyebrow text-sm ink-mute">Tassy Scholar · {view.statusLabel}</p>
      <h1 className="h-display serif mt-2 text-3xl">{headline(view)}</h1>
      {view.studentFirstName && <p className="ink-soft mt-1">{view.studentFirstName}&rsquo;s school ride</p>}

      {view.status === 'cancelled' ? (
        <p className="ink-soft mt-4">
          If this is a surprise, please call Tassy Transportation right away and we will sort out
          another ride.
        </p>
      ) : (
        <>
          <ol className="mt-6 space-y-2" aria-label="Ride progress">
            {view.stages.map((s, i) => (
              <li
                key={s.key}
                aria-current={i === currentStage && view.status !== 'completed' ? 'step' : undefined}
                className={`flex items-center justify-between rounded-xl border px-4 py-2 text-sm ${
                  s.done ? 'border-line ink-soft' : 'border-line ink-mute'
                } ${i === currentStage && view.status !== 'completed' ? 'font-medium' : ''}`}
              >
                <span>
                  <span aria-hidden="true">{s.done ? '●' : '○'} </span>
                  {s.label}
                </span>
                {s.timeLabel && <span className="text-xs ink-mute">{s.timeLabel}</span>}
              </li>
            ))}
          </ol>

          {view.showMap && view.location ? (
            <LiveRideMap location={view.location} />
          ) : view.status !== 'completed' ? (
            <div data-testid="ride-map-promise" className="mt-6 rounded-xl border border-line p-4">
              <p className="text-sm font-medium">Live map</p>
              <p className="ink-soft mt-1 text-sm">
                {view.status === 'assigned'
                  ? 'The live map appears here when your driver is on the way.'
                  : 'The live map will appear as soon as your driver’s location reaches us.'}
              </p>
            </div>
          ) : null}

          <div className="mt-6 flex items-center gap-4">
            {view.driverPhotoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={view.driverPhotoUrl}
                alt={view.driverFirstName ? `Photo of ${view.driverFirstName}, your driver` : 'Your driver'}
                width={64}
                height={64}
                className="h-16 w-16 rounded-full border border-line object-cover"
              />
            ) : (
              <div
                aria-hidden="true"
                className="flex h-16 w-16 items-center justify-center rounded-full border border-line text-xl font-medium"
              >
                {view.driverInitials ?? '·'}
              </div>
            )}
            <dl className="grid grid-cols-1 gap-1 text-base">
              {view.driverFirstName && (
                <div>
                  <dt className="sr-only">Driver</dt>
                  <dd className="font-medium">{view.driverFirstName}</dd>
                </div>
              )}
              {view.vehicle && (
                <div>
                  <dt className="sr-only">Vehicle</dt>
                  <dd>
                    {view.vehicle}
                    {view.vehiclePlate && <span className="ink-mute"> · Plate {view.vehiclePlate}</span>}
                  </dd>
                </div>
              )}
            </dl>
          </div>

          <dl className="mt-6 grid grid-cols-1 gap-4 text-base">
            {view.pickupStreet && (
              <div>
                <dt className="text-sm ink-mute">Pickup</dt>
                <dd className="font-medium">{view.pickupStreet}</dd>
              </div>
            )}
            {view.dropoffStreet && (
              <div>
                <dt className="text-sm ink-mute">Drop-off</dt>
                <dd className="font-medium">{view.dropoffStreet}</dd>
              </div>
            )}
            {view.scheduledLabel && (
              <div>
                <dt className="text-sm ink-mute">Scheduled pickup time</dt>
                <dd className="font-medium">{view.scheduledLabel}</dd>
                <dd className="text-xs ink-mute mt-1">This is the scheduled time, not a live estimate.</dd>
              </div>
            )}
          </dl>
        </>
      )}
    </div>
  );
}
