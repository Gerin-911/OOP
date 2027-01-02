"use client";

import { useState } from "react";
import { AlertTriangle, Loader2, Send } from "lucide-react";
import type { DocumentDetail } from "@livingdocs/shared";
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

interface SubmitReviewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  doc: Pick<DocumentDetail, "id" | "title" | "currentVersion" | "filePath">;
  hasUnsavedChanges: boolean;
  isSubmitting: boolean;
  onConfirm: (options: {
    saveBeforeSubmit: boolean;
    note?: string;
  }) => Promise<void>;
}

function InnerSubmitReviewForm({
  doc,
  hasUnsavedChanges,
  isSubmitting,
  onClose,
  onConfirm,
}: {
  doc: Pick<DocumentDetail, "id" | "title" | "currentVersion" | "filePath">;
  hasUnsavedChanges: boolean;
  isSubmitting: boolean;
  onClose: () => void;
  onConfirm: (options: {
    saveBeforeSubmit: boolean;
    note?: string;
  }) => Promise<void>;
}) {
  const [saveBeforeSubmit, setSaveBeforeSubmit] = useState(hasUnsavedChanges);
  const [note, setNote] = useState("");

  const handleConfirm = async () => {
    const trimmedNote = note.trim();
    await onConfirm({
      saveBeforeSubmit: hasUnsavedChanges && saveBeforeSubmit,
      note: trimmedNote || undefined,
    });
  };

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
        <p className="font-semibold text-slate-900">{doc.title}</p>
        <p className="mt-0.5 font-mono text-[11px] text-slate-500">
          {doc.filePath} · v{doc.currentVersion}
        </p>
        <div className="mt-2 flex items-center gap-2 text-[11px] text-slate-600">
          <span className="rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 font-medium text-slate-700">
            DRAFT
          </span>
          <span>→</span>
          <span className="rounded border border-sky-200 bg-sky-100 px-1.5 py-0.5 font-medium text-sky-800">
            IN_REVIEW
          </span>
          <span className="text-slate-500">(Hàng đợi Staff Reviewer)</span>
        </div>
      </div>

      {hasUnsavedChanges ? (
        <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50/80 p-3 text-xs text-amber-950">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
            <div className="space-y-1">
              <p className="font-semibold">Bạn đang có chỉnh sửa chưa lưu</p>
              <p className="leading-relaxed text-amber-900">
                Chọn lưu tự động bên dưới để cập nhật phiên bản Markdown mới
                nhất lên máy chủ trước khi chuyển tài liệu sang{" "}
                <code className="font-mono">IN_REVIEW</code>.
              </p>
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2 pl-6 font-medium text-amber-950">
            <input
              type="checkbox"
              checked={saveBeforeSubmit}
              onChange={(event) => setSaveBeforeSubmit(event.target.checked)}
              className="size-3.5 rounded border-amber-400 accent-slate-900"
            />
            <span>Lưu bản nháp hiện tại trước khi gửi duyệt</span>
          </label>
        </div>
      ) : null}

      <div className="space-y-1.5">
        <Label
          htmlFor="submit-review-note"
          className="text-xs font-medium text-slate-700"
        >
          Ghi chú gửi duyệt cho phiên bản (tùy chọn)
        </Label>
        <Textarea
          id="submit-review-note"
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder="VD: Đã rà soát tham số API và cập nhật ví dụ payload theo commit mới nhất..."
          rows={3}
          disabled={isSubmitting}
          className="resize-none text-xs"
        />
        <p className="text-[11px] text-slate-500">
          Nếu nhập ghi chú, hệ thống sẽ lưu ghi chú vào change log của phiên bản
          trước khi gọi <code className="font-mono">POST /submit</code>.
        </p>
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
          data-testid="confirm-submit-review-button"
          disabled={isSubmitting}
          onClick={() => void handleConfirm()}
        >
          {isSubmitting ? (
            <>
              <Loader2 className="mr-1.5 size-4 animate-spin" />
              Đang gửi duyệt...
            </>
          ) : (
            <>
              <Send className="mr-1.5 size-4" />
              Xác nhận gửi duyệt
            </>
          )}
        </Button>
      </DialogFooter>
    </div>
  );
}

export function SubmitReviewDialog({
  open,
  onOpenChange,
  doc,
  hasUnsavedChanges,
  isSubmitting,
  onConfirm,
}: SubmitReviewDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <Send className="size-4 text-slate-900" />
            Gửi tài liệu vào hàng đợi kiểm duyệt
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-500">
            Sau khi gửi duyệt, tài liệu sẽ chuyển sang trạng thái{" "}
            <strong className="text-slate-700">In Review</strong> và tạm khóa
            biên tập đối với Developer cho tới khi Staff Reviewer xử lý.
          </DialogDescription>
        </DialogHeader>

        {open ? (
          <InnerSubmitReviewForm
            key={`${doc.id}-${doc.currentVersion}-${hasUnsavedChanges ? "dirty" : "clean"}`}
            doc={doc}
            hasUnsavedChanges={hasUnsavedChanges}
            isSubmitting={isSubmitting}
            onClose={() => onOpenChange(false)}
            onConfirm={onConfirm}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
