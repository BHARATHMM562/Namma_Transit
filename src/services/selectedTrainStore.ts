/**
 * Shared store for tracking the active selected train across Plan Nav and Metro Map views.
 * Ensures selecting a train in Plan Nav (Upcoming Trains or Full Timetable Matrix)
 * dynamically highlights and focuses the train on the Leaflet Map with live position tracking.
 */
class SelectedTrainStore {
  private selectedTripId: string | null = null;
  private selectedTrainId: string | null = null;
  private source: 'plan' | 'map' | null = null;
  private listeners: Set<() => void> = new Set();

  public getSelectedTripId(): string | null {
    return this.selectedTripId;
  }

  public getSelectedTrainId(): string | null {
    return this.selectedTrainId;
  }

  public getSource(): 'plan' | 'map' | null {
    return this.source;
  }

  public setSelectedTrip(
    tripId: string | null,
    source: 'plan' | 'map' | null = null,
    trainId: string | null = null
  ) {
    this.selectedTripId = tripId;
    this.selectedTrainId = trainId;
    this.source = source;
    this.notify();
  }

  public clearSelection() {
    this.selectedTripId = null;
    this.selectedTrainId = null;
    this.source = null;
    this.notify();
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify() {
    this.listeners.forEach((fn) => {
      try {
        fn();
      } catch (e) {
        console.error(e);
      }
    });
  }
}

export const selectedTrainStore = new SelectedTrainStore();
