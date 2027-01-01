# KAN-68 — Free API Key Pool & Ollama qwen2.5-coder:3b

## 1. Mục tiêu

Tổng hợp kết quả triển khai các subtasks KAN-70, KAN-71, KAN-72 và KAN-73 thuộc KAN-68.

## 2. Kết quả thực hiện

### 2.1. KAN-70 — Collect Free API Keys

- Thu thập và cấu hình 4 API keys.
- Nguồn: 3 keys Google AI Studio (Gemini) và 1 key Groq.
- Nguồn đóng góp: tài khoản cá nhân và thành viên trong nhóm.
- Kết quả kiểm tra trên FreeLLMAPI: 4/4 keys Healthy.
- Không đưa giá trị API key vào tài liệu hoặc Git repository.

**Giới hạn:** Hiện có 4 keys từ 2 nhà cung cấp, chưa đạt mục tiêu 6–12 keys từ 3 nền tảng.

GitHub Models đã ngừng hoạt động theo thông báo chính thức ngày 30/07/2026 nên không tiếp tục tính GitHub Models là nguồn key khả dụng.

### 2.2. KAN-71 — Standardize Environment Variables

Đã chuẩn hóa các biến môi trường:

- `GITHUB_MODELS_TOKENS`
- `GROQ_API_KEYS`
- `GEMINI_API_KEYS`
- `OLLAMA_BASE_URL`
- `OLLAMA_MODEL`

Đã kiểm tra:

- `.env` được Git ignore.
- `.env.example` được giữ trong repository.
- Không đưa API key thật vào source code hoặc Git.

### 2.3. KAN-72 — Install and Configure Ollama

Môi trường đã kiểm tra:

- Ollama version: `0.40.26`.
- Model: `qwen2.5-coder:3b`.
- Quantization: `Q4_K_M`.
- Context length: `32768`.
- GPU: NVIDIA RTX 2050 4GB.
- Ollama host: `0.0.0.0:11434`.

Đã kiểm tra kết nối từ Docker đến Ollama thành công.

Kết quả inference:

- Các lần chạy warm có thời gian khoảng 0.7–7.4 giây.
- Lần chạy cold đầu tiên khoảng 30.4 giây ở Ollama và 44.4 giây ở client.
- Đã quan sát tổng GPU memory usage khoảng 2219 MiB / 4096 MiB trong lần đo.

**Giới hạn:** Chưa thể kết luận mọi request đều hoàn thành dưới 10 giây. Số liệu GPU là mức sử dụng tổng quan sát được, không phải phép đo riêng VRAM của tiến trình Ollama.

### 2.4. KAN-73 — AI Setup Documentation

Đã tạo tài liệu:

`docs/ai-setup.md`

Tài liệu gồm:

- Prerequisites và cấu hình môi trường.
- Cấu hình Ollama và model.
- Docker Compose.
- Health endpoints.
- Resource monitoring.
- Shutdown và troubleshooting.

Kiểm tra Markdown bằng markdownlint: không có lỗi.

Commit tài liệu:

`eb9361c docs(ai): add AI Engine setup guide`

## 3. Đối chiếu Acceptance Criteria

| Acceptance Criteria | Kết quả | Đánh giá |
|---|---|---|
| Có 6–12 API keys hoạt động | 4 keys Healthy | Chưa đạt |
| Có keys từ 3 nền tảng | 2 nhà cung cấp | Chưa đạt |
| Ollama chạy model qwen2.5-coder:3b | Đã cài đặt và kiểm tra | Đạt |
| JSON inference dưới 10 giây | Warm: 0.7–7.4 giây; cold vượt 10 giây | Đạt một phần |
| VRAM không vượt 3.0 GB | Tổng GPU memory quan sát 2219 MiB | Có số liệu quan sát, chưa xác nhận riêng Ollama |
| Có tài liệu hướng dẫn setup | `docs/ai-setup.md` | Đạt |

## 4. Tổng kết trạng thái Subtasks

| Subtask | Nội dung | Kết quả |
|---|---|---|
| KAN-70 | Thu thập API keys | Có 4/4 keys Healthy |
| KAN-71 | Chuẩn hóa biến môi trường | Đã thực hiện |
| KAN-72 | Cài đặt và cấu hình Ollama | Đã thực hiện |
| KAN-73 | Viết tài liệu AI setup | Đã thực hiện |

Trạng thái Jira cần được đối chiếu theo workflow và kết quả review của nhóm. Không tự động xem các subtask đang chờ review là đã được nghiệm thu.

## 5. Kết luận

Các hạng mục cấu hình môi trường, triển khai Ollama và tài liệu hướng dẫn đã có kết quả kiểm tra. Tuy nhiên, Acceptance Criteria về số lượng API keys, số nền tảng và thời gian inference ở cold start chưa được đáp ứng đầy đủ.

Đề nghị nhóm review kết quả thực tế và thống nhất hướng xử lý các tiêu chí còn thiếu trước khi đóng KAN-68.

**Lưu ý bảo mật:** Báo cáo không chứa API key thật, token hoặc thông tin xác thực.
