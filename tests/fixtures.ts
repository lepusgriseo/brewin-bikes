import { Bike, Part, Ride } from "../src/types";
import { SlotId } from "../src/slots";

export function bike(over: Partial<Bike> = {}): Bike {
  return {
    path: "Bikes/Arkose.md",
    title: "Arkose",
    make: "Genesis",
    model: "Arkose",
    year: 2019,
    size: "M",
    wheelSize: "650b",
    type: "geared",
    status: "active",
    baseKm: 0,
    weightKg: null,
    lastCheck: null,
    notes: null,
    ...over,
  };
}

export function part(over: Partial<Part> = {}): Part {
  return {
    path: "Parts/Chain.md",
    title: "Shimano CN-HG601 chain",
    slots: ["chain"] as SlotId[],
    rawSlot: "chain",
    make: "Shimano",
    model: "CN-HG601",
    spec: "11-speed",
    setup: null,
    status: "fitted",
    fittedTo: "Arkose",
    fittedOn: "2026-01-01",
    fittedAtKm: 0,
    removedOn: null,
    intervalKm: 3000,
    intervalMonths: null,
    lastService: null,
    purchased: null,
    price: null,
    removedFrom: null,
    plannerTask: null,
    quantity: 1,
    notes: null,
    ...over,
  };
}

export function ride(over: Partial<Ride> = {}): Ride {
  return { path: "Activities/2026-09-06 Ride 13.1km.md", date: "2026-09-06", km: 13.1, bike: "Arkose", ...over };
}
