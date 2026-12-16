"use client";

import { Sun, Moon } from "lucide-react";
import { useTheme } from "next-themes";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";

// White theme is forced for the entire app. Keep the component for
// backward compatibility but render a no-op toggle — no actual theme switch.
export function ThemeToggle() {
  return null;
}