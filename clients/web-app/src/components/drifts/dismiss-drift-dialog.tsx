"use client";

import { useState } from "react";
import { Loader2, XCircle } from "lucide-react";
import type { DriftAlert } from "@livingdocs/shared";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  DISMISS_REASON_PRESETS,
  formatDriftShortLabel,
} from "@/lib/drift-helpers";
import { cn } from "@/lib/utils";

interface DismissDriftDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  drift: Pick<DriftAlert, "id" | "prNumber" | "groundingEvidence" | "documentTitle">;
  isSubmitting: boolean;
  onConfirm: (note: string) => Promise<void>;
}

function InnerDismissForm({
  drift,
  isSubmitting,
  onClose,
  onConfirm,
}: {
  drift: Pick<DriftAlert, "id" | "prNumber" | "groundingEvidence" | "documentTitle">;
  isSubmitting: boolean;
  onClose: () => void;
  onConfirm: (note: string) => Promise<void>;
}) {
  const [selectedPresetId, setSelectedPresetId] = useState<string>(
    DISMISS_REASON_PRESETS[0]?.id ?? "false-positive"
  );
  const [customNote, setCustomNote] = useState<string>(
    DISMISS_REASON_PRESETS[0]?.note ?? ""
  );

  const handleSelectPreset = (presetId: string, presetNote: string) => {
    setSelectedPresetId(presetId);
    setCustomNote(presetNote);
  };

  const handleConfirm = async () => {
    const finalNote =
      customNote.trim() ||
      DISMISS_REASON_PRESETS.find((p) => p.id === selectedPresetId)?.note ||
      "Bỏ qua cảnh báo Drift.";
    await onConfirm(finalNote);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
        <p className="font-semibold text-slate-900">
          {drift.documentTitle ?? formatDriftShortLabel(drift)}
        </p>
        {drift.groundingEvidence?.filePath ? (
          <p className="mt-0.5 truncate font-mono text-[11px] text-slate-500">
            {drift.groundingEvidence.filePath}
          </p>
        ) : null}
      </div>

      {/* 1-click preset reason chips */}
      <div className="space-y-2">
        <Label className="text-xs font-medium text-slate-700">
          Chọn nhanh lý do bỏ qua
        </Label>
        <div className="flex flex-col gap-1.5">
          {DISMISS_REASON_PRESETS.map((preset) => {
            const active = selectedPresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                data-testid={`dismiss-preset-${preset.id}`}
                onClick={() => handleSelectPreset(preset.id, preset.note)}
                className={cn(
                  "rounded-lg border px-3 py-2 text-left text-xs transition-all",
                  active
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
                )}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-1.5">
        <Label
          htmlFor="dismiss-drift-note"
          className="text-xs font-medium text-slate-700"
        >
          Ghi chú chi tiết (tùy chọn)
        </Label>
        <Textarea
          id="dismiss-drift-note"
          data-testid="dismiss-note-textarea"
          value={customNote}
          onChange={(event) => {
            setCustomNote(event.target.value);
            setSelectedPresetId("custom");
          }}
          rows={3}
          disabled={isSubmitting}
          placeholder="Nhập lý do bỏ qua cảnh báo để lưu vào nhật ký..."
          className="resize-none text-xs"
        />
      </div>

      <DialogFooter className="gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={isSubmitting}
          onClick={onClose}
        >
          Hủy
        </Button>
        <Button
          type="button"
          variant="destructive"
          data-testid="confirm-dismiss-drift-button"
          disabled={isSubmitting}
          onClick={() => void handleConfirm()}
        >
          {isSubmitting ? (
            <>
              <Loader2 className="mr-1.5 size-4 animate-spin" />
              Đang xử lý...
            </>
          ) : (
            <>
              <XCircle className="mr-1.5 size-4" />
              Xác nhận bỏ qua
            </>
          )}
        </Button>
      </DialogFooter>
    </div>
  );
}

export function DismissDriftDialog({
  open,
  onOpenChange,
  drift,
  isSubmitting,
  onConfirm,
}: DismissDriftDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <XCircle className="size-4 text-red-600" />
            Bỏ qua cảnh báo Drift (Dismiss)
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-500">
            Cảnh báo sẽ chuyển sang trạng thái{" "}
            <strong className="text-slate-700">Dismissed</strong> và không tạo
            bản nháp tài liệu mới.
          </DialogDescription>
        </DialogHeader>

        {open ? (
          <InnerDismissForm
            key={drift.id}
            drift={drift}
            isSubmitting={isSubmitting}
            onClose={() => onOpenChange(false)}
            onConfirm={onConfirm}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
