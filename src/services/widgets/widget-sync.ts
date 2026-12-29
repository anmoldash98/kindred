import type { ContactPerson } from '@/domain/contacts/types';
import { buildWidgetTimeline } from '@/domain/widgets/widget-timeline';
import UpcomingDatesWidget from '@/widgets/UpcomingDatesWidget';

/**
 * Pushes the next two months of "upcoming dates" to the Home Screen widget. Widgets are a
 * nicety, so any failure (for example on a platform without widgets) is swallowed.
 */
export async function syncUpcomingDatesWidget(
  people: ContactPerson[],
  now: Date = new Date(),
): Promise<void> {
  try {
    UpcomingDatesWidget.updateTimeline(buildWidgetTimeline(people, now));
  } catch {
    // Intentionally ignored.
  }
}
