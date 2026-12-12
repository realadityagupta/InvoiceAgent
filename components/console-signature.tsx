"use client";
import { useEffect } from "react";
import { COPYRIGHT } from "@/lib/owner";

/** Signs the browser console, for anyone inspecting or copying the site. */
export function ConsoleSignature() {
  useEffect(() => {
    console.info(
      `%cBillBot%c\n${COPYRIGHT}\nDesigned and built by Aditya Gupta. Copying or reusing this site's code, design or content without written permission is not allowed.`,
      "font: 700 16px system-ui; color: #2563eb",
      "font: 12px system-ui; color: #475569",
    );
  }, []);
  return null;
}
