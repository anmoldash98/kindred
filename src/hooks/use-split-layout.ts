import { useWindowDimensions } from 'react-native';

/**
 * Minimum window width (pt) for showing the people list and person details side by side.
 * Regular iPhones in portrait and iPhone Duo Split View windows stay single-column; the open
 * iPhone Duo display gets two panes.
 */
export const SPLIT_LAYOUT_MIN_WIDTH = 600;

export type SplitLayout = {
  isSplit: boolean;
  /** Width of the list pane: the full window when single-column. */
  listPaneWidth: number;
};

/**
 * Reads the live window size, so the layout follows the window as it resizes (folding,
 * unfolding, Split View) rather than assuming a fixed screen.
 */
export function useSplitLayout(): SplitLayout {
  const { width } = useWindowDimensions();
  const isSplit = width >= SPLIT_LAYOUT_MIN_WIDTH;
  // An even split puts the pane divider on the fold when the device is open like a book.
  return { isSplit, listPaneWidth: isSplit ? Math.round(width / 2) : width };
}
