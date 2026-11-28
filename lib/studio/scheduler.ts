"use client";

import {
  detectDeviceCapabilities,
  type DeviceCapabilities,
} from "@/lib/studio/device-capabilities";

export interface ScheduledJob<T> {
  id: string;
  label: string;
  controller: AbortController;
  promise: Promise<T>;
}

/**
 * Estimates peak working memory (in MB) for an RGBA buffer + intermediate canvas pipeline.
 */
export function estimatePipelineMemoryMb(width: number, height: number, scale: number = 1): number {
  const outW = width * scale;
  const outH = height * scale;
  // ~3 working RGBA buffers (4 bytes/pixel) + float scratch
  const bytes = outW * outH * 4 * 4;
  return Math.round((bytes / (1024 * 1024)) * 10) / 10;
}

class ProcessingScheduler {
  private activeController: AbortController | null = null;
  private activeJobId: string | null = null;

  async getCapabilities(): Promise<DeviceCapabilities> {
    return detectDeviceCapabilities();
  }

  /**
   * Cancels any currently running studio job and starts a new one with a fresh AbortSignal.
   */
  schedule<T>(
    label: string,
    task: (signal: AbortSignal) => Promise<T>
  ): ScheduledJob<T> {
    if (this.activeController) {
      this.activeController.abort();
    }

    const controller = new AbortController();
    const id = `job_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    this.activeController = controller;
    this.activeJobId = id;

    const promise = task(controller.signal).finally(() => {
      if (this.activeJobId === id) {
        this.activeController = null;
        this.activeJobId = null;
      }
    });

    return { id, label, controller, promise };
  }

  cancelActive(): void {
    if (this.activeController) {
      this.activeController.abort();
      this.activeController = null;
      this.activeJobId = null;
    }
  }

  isRunning(): boolean {
    return this.activeController !== null;
  }
}

export const studioScheduler = new ProcessingScheduler();
