"use client";

import { CpuLab } from "@/modules/cpu-visualizer/CpuLab";
import { logActivity } from "@/lib/prefs";

export default function CpuPage() {
  return <CpuLab log={(label, detail) => logActivity("cpu", label, detail)} />;
}
