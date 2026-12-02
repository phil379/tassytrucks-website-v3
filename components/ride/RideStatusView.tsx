import type { DriverLocation, RideStatus, RideView } from '@/lib/ride-link';
import LiveRideMap from '@/components/ride/LiveRideMap';

/**
 * The "where is my ride" page body. Presentational only: it renders a RideView (lib/ride-link.ts),
 * which by construction holds no phone number, no full name, no house number and no price.
 */

const STEPS: RideStatus[] = ['assigned', 'on_the_way', 'arrived', 'in_progress', 'completed'];
const STEP_LABEL: Record<RideStatus, string> = {
  assigned: 'Assigned',
  on_the_way: 'On the way',
  arrived: 'Arrived',
  in_progress: 'In progress',
  completed: 'Completed',
};

function headline(view: RideView): string {
  const who = view.driverFirstName ?? 'Your driver';
  switch (view.status) {
    case 'assigned':
      return `${who} is assigned to your ride`;
    case 'on_the_way':
      return `${who} is on the way`;
    case 'arrived':
      return `${who} has arrived`;
    case 'in_progress':
      return 'Your ride is in progress';
    case 'completed':
      return 'Your ride is complete';
  }
}

/** The live map, drawn only when the view allows it: a premium line, an active ride, and a
 *  real driver-reported fix. Before the driver starts rolling (or before the first fix
 *  reaches us) the same slot carries the promise instead — never a fake marker. */
export function RideMap({ location }: { location: DriverLocation }) {
  return <LiveRideMap location={location} />;
}

function MapPromise({ status }: { status: RideStatus }) {
  return (
    <div data-testid="ride-map-promise" className="mt-6 rounded-xl border border-line p-4">
      <p className="text-sm font-medium">Live map</p>
      <p className="ink-soft mt-1 text-sm">
        {status === 'assigned'
          ? 'The live map appears here when your driver is on the way.'
          : 'The live map will appear as soon as your driver’s location reaches us.'}
      </p>
    </div>
  );
}

export default function RideStatusView({ view }: { view: RideView }) {
  const current = STEPS.indexOf(view.status);
  return (
    <div data-testid="ride-status" data-status={view.status}>
      <p className="eyebrow text-sm ink-mute">{view.statusLabel}</p>
      <h1 className="h-display serif mt-2 text-3xl">{headline(view)}</h1>

      <ol className="mt-6 flex flex-wrap gap-2" aria-label="Ride progress">
        {STEPS.map((s, i) => (
          <li
            key={s}
            aria-current={i === current ? 'step' : undefined}
            className={`rounded-full border px-3 py-1 text-xs ${
              i === current
                ? 'border-[color:var(--gold)] bg-[color:var(--gold)]/15 font-medium'
                : i < current
                  ? 'border-line ink-soft'
                  : 'border-line ink-mute'
            }`}
          >
            {STEP_LABEL[s]}
          </li>
        ))}
      </ol>

      <dl className="mt-6 grid grid-cols-1 gap-4 text-base">
        {view.driverFirstName && (
          <div>
            <dt className="text-sm ink-mute">Driver</dt>
            <dd className="font-medium">{view.driverFirstName}</dd>
          </div>
        )}
        {view.vehicle && (
          <div>
            <dt className="text-sm ink-mute">Vehicle</dt>
            <dd className="font-medium">{view.vehicle}</dd>
          </div>
        )}
        {view.pickupStreet && (
          <div>
            <dt className="text-sm ink-mute">Pickup</dt>
            <dd className="font-medium">{view.pickupStreet}</dd>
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

      {view.showMap && view.location ? (
        <RideMap location={view.location} />
      ) : view.premiumLine && view.status !== 'completed' ? (
        <MapPromise status={view.status} />
      ) : null}
    </div>
  );
}

/** The one page for a wrong link, an expired one, a cancelled ride, an error, or the feature off. */
export function NeutralRidePage() {
  return (
    <div data-testid="ride-neutral">
      <h1 className="h-display serif text-3xl">This ride link is not available</h1>
      <p className="ink-soft mt-4">
        Ride links work only for a short time around a trip. If you need help with a ride, contact Tassy
        Transportation.
      </p>
    </div>
  );
}
