import type { Metadata } from "next";
import TransitApp from "./TransitApp";

export const metadata: Metadata = {
  title: "Transit Lab — Celestial timing without the certainty",
  description:
    "An evidence-aware, animated planetary transit timeline with device-local reminders and calendar export.",
};

export default function Home() {
  return <TransitApp />;
}
