# NEVA

NEVA là ứng dụng theo dõi thị trường và mô phỏng giao dịch, được xây dựng bằng Expo/React Native. Dự án gồm ứng dụng chạy trên web và thiết bị di động, cùng Node.js API phục vụ tài khoản, dữ liệu thị trường và báo cáo rủi ro.

## Tính năng

- **Tài khoản:** đăng ký, đăng nhập bằng email và cụm từ khôi phục gồm sáu từ; quản lý phiên đăng nhập.
- **Thị trường:** xem biểu đồ và dữ liệu cổ phiếu, tìm kiếm mã và quản lý danh sách theo dõi.
- **Giao dịch demo:** đặt lệnh mô phỏng, theo dõi vị thế, danh mục và lãi/lỗ; không gửi lệnh tới sàn.
- **Danh mục:** xem phân tích, biểu đồ lãi/lỗ vị thế mở và lãi/lỗ đã chốt theo ngày, mức tập trung, ghi nhật ký trên thiết bị và xuất lịch sử/vị thế ra CSV.
- **Tin đã lưu:** đánh dấu bài viết và đọc lại trên cùng thiết bị.
- **Cảnh báo giá:** nhận push một lần khi cổ phiếu chạm mức giá đã đặt (cần cấu hình Alpaca và EAS; xem hướng dẫn bên dưới).
- **Phân tích rủi ro:** chạy phân tích theo phiên cho một số mã cổ phiếu, xem báo cáo và nhận báo cáo email nếu đã cấu hình.
- **Tin tức:** đọc tin thị trường; dịch nội dung cần khóa Groq.
- **Web và mobile:** giao diện Expo/React Native hỗ trợ trình duyệt và Expo Go.

> NEVA cung cấp công cụ theo dõi và mô phỏng, không phải dịch vụ môi giới hay khuyến nghị đầu tư.

## Công nghệ

- **Frontend:** React Native 0.88, Expo SDK 58, React Native Web, Expo Router, lightweight-charts.
- **Backend:** Node.js 22, HTTP API tích hợp trong dự án, WebSocket, PostgresQL.
- **Phân tích:** Python, pandas, NumPy, scikit-learn, PyTorch, Databento và exchange-calendars.
- **Đóng gói:** Docker và Docker Compose.
- **Nguồn dữ liệu tùy chọn:** Alpaca market data; Groq cho dịch tin và phần giải thích báo cáo.

## Yêu cầu

- Node.js 22 và npm.
- Python 3 cùng pip nếu chạy phân tích rủi ro trên máy.
- Docker Desktop nếu dùng Docker Compose.
- Expo Go trên điện thoại nếu thử nghiệm ứng dụng native.

## Chạy trên máy

1. Cài dependencies:

   ```sh
   npm ci
   ```

2. Tạo file `.env` ở thư mục gốc nếu cần cấu hình backend (xem [Biến môi trường](#biến-môi-trường)).

3. Khởi chạy API và Expo:

   ```sh
   npm start
   ```
   ![QR mở NEVA bằng Expo Go]![expo-qr](./qr-expo.png)

   Expo CLI sẽ hiển thị QR động trong terminal. Mở Expo Go trên Android hoặc iOS rồi quét cùng mã QR này; không cần mã riêng cho từng hệ điều hành. QR chỉ dùng khi Metro đang chạy và điện thoại truy cập được địa chỉ LAN của máy tính. Cho phép kết nối qua firewall nếu được hỏi. Script `npm start` cũng khởi động API tại cổng `8787`.

Các lệnh khác:

```sh
npm run web          # Chạy Expo Web cùng API cục bộ
npm run api          # Chỉ chạy API
npm run build:web    # Export bản web vào dist/
npm test             # Chạy kiểm thử Node.js
npm run test:risk    # Chạy kiểm thử Python cho phần phân tích
```

## Chạy bằng Docker

Từ thư mục gốc của dự án:

```sh
docker compose up -d --build
```

Compose khởi động API và bản web tại [http://localhost:8787](http://localhost:8787), đồng thời chạy Expo Metro tại cổng `8081`.

QR không được lưu cố định trong README: địa chỉ của nó phụ thuộc IP LAN của máy chạy dự án và Metro phải đang hoạt động. Android và iOS dùng chung một QR. Khi Expo chạy nền trong Docker, log có thể không hiển thị QR. Có hai cách mở app:

1. Điện thoại và máy chạy Docker phải cùng mạng LAN.
2. **Nhập URL trong Expo Go:** chọn nhập URL thủ công và nhập `exp://<IPv4-của-máy-chạy-Docker>:8081`.
3. **Muốn quét QR:** dừng Metro trong Docker, giữ API chạy, rồi chạy Expo trên máy host để CLI hiển thị QR tương tác:

   ```sh
   docker compose stop expo
   npm start
   ```

4. Cho phép các cổng `8081` và `8787` qua firewall của máy chủ.

Các lệnh quản lý:

```sh
docker compose ps
docker compose logs -f
docker compose down
```

Dữ liệu tài khoản PostgresQL và bộ nhớ đệm phân tích được lưu trong Docker volumes để không mất khi container được tạo lại. `docker compose down` không xóa volumes. Không dùng `docker compose down -v` trừ khi chủ động muốn xóa dữ liệu.

Có thể đổi cổng host bằng các biến `NEVA_PORT` (mặc định `8787`) và `EXPO_PORT` (mặc định `8081`). Tạo file `.env` cạnh `docker-compose.yml` để Docker Compose đọc các biến cấu hình.

## Biến môi trường

Các biến dưới đây là tùy chọn trừ khi cần tính năng tương ứng:

| Biến | Mục đích |
| --- | --- |
| `PORT` | Cổng API; mặc định `8787`. |
| `NEVA_BIND_HOST` | Địa chỉ bind của API. Dùng `0.0.0.0` trong container. |
| `NEVA_DATABASE` | PostgresQL. |
| `NEVA_PUBLIC_ORIGIN` | Origin web được phép gọi API. Khi dùng web qua LAN hoặc domain, đặt đúng origin, ví dụ `http://192.168.1.10:8787`. |
| `APCA_API_KEY_ID`, `APCA_API_SECRET_KEY` | Khóa Alpaca để lấy dữ liệu cổ phiếu và market stream. |
| `DATABENTO_API_KEY` | Khóa Databento để tải dữ liệu lịch sử cho phân tích rủi ro. |
| `GROQ_API_KEY` | Khóa Groq cho dịch tin và phần giải thích báo cáo rủi ro. |
| `SMTP_HOST`, `SMTP_USER`, `SMTP_PASSWORD` | Cấu hình SMTP để gửi báo cáo email. |
| `SMTP_PORT` | Cổng SMTP; mặc định `465` (SSL). Cổng khác dùng STARTTLS. |
| `SMTP_FROM` | Địa chỉ gửi email; mặc định dùng `SMTP_USER`. |
| `NEVA_PYTHON` | Lệnh chạy Python; mặc định `python` trên máy local. |
| `EXPO_PUBLIC_MARKET_URL` | Ghi đè URL API thị trường trong ứng dụng Expo. |
| `EXPO_PUBLIC_RISK_URL` | Ghi đè URL API phân tích rủi ro trong ứng dụng Expo. |
| `EXPO_PUBLIC_EAS_PROJECT_ID` | EAS project ID để đăng ký thiết bị nhận push; Docker Compose chuyển biến này tới Expo Metro. |

`npm start` đọc `.env.mobile.local`; API cũng đọc `.env` và `.env.risk.local`. Docker Compose đọc `.env` ở thư mục gốc và chuyển các biến được khai báo trong `docker-compose.yml` vào container. Không commit file `.env` hoặc khóa API vào Git.

### Cấu hình push cảnh báo giá

1. Tạo/đăng nhập dự án EAS (`npx eas login`, `npx eas init`) và dùng project ID do EAS cấp. Có thể đặt ID trong `.env.mobile.local` khi chạy Expo trên máy host hoặc `.env` khi dùng Compose:

   ```env
   EXPO_PUBLIC_EAS_PROJECT_ID=<EAS-project-ID>
   ```

2. Tạo development build cho thiết bị (`npx eas build --profile development --platform android` hoặc `ios`) và cài build đó. Expo Go không phải môi trường xác thực push từ xa đáng tin cậy, đặc biệt trên Android.
3. Cấp quyền thông báo trong ứng dụng, mở biểu tượng chuông ở biểu đồ cổ phiếu và tạo cảnh báo. Máy chủ cần `APCA_API_KEY_ID` và `APCA_API_SECRET_KEY`; mức giá được kiểm tra khoảng 30 giây/lần khi API đang chạy.
4. Với iOS, cấu hình thông tin push/APNs cho EAS project. Push thật không thể xác nhận nếu chưa có project, build và thông tin xác thực thiết bị tương ứng.

Nhật ký giao dịch và tin đã lưu chỉ nằm trong AsyncStorage của thiết bị, không đồng bộ giữa thiết bị và không tạo bảng database mới. Token push và cảnh báo giá được lưu trong JSON trạng thái tài khoản hiện có. CSV được tải xuống trên web hoặc mở bảng chia sẻ tệp trên iOS/Android.

Không có khóa Alpaca thì API vẫn khởi động, nhưng dữ liệu cổ phiếu/stream sẽ không khả dụng. Nếu chưa cấu hình Groq hoặc SMTP, ứng dụng vẫn chạy; các tính năng tương ứng sẽ không thực hiện dịch, tạo phần giải thích AI hoặc gửi email.

## Kiểm thử

```sh
npm test
npm run test:risk
npm run test:chart
npm run test:ui
```

`npm run test:risk` cần cài dependencies Python trước. Dùng Python 3 và cài requirements của mô hình:

```sh
python -m pip install -r AI_MODEL/research/msft_month_baseline/requirements.txt
```

Để chạy phân tích rủi ro local, cài thêm thư viện dịch vụ và đặt `DATABENTO_API_KEY`:

```sh
python -m pip install exchange-calendars databento requests
```

## Hướng dẫn sử dụng

1. Mở ứng dụng trên web hoặc Expo Go.
2. Tạo tài khoản bằng email; lưu cụm từ khôi phục sáu từ ở nơi an toàn. Cụm từ này được dùng để đăng nhập.
3. Dùng tab **Thị trường** để tìm mã, xem biểu đồ và thêm mã vào danh sách theo dõi.
4. Dùng **Trade demo** để thử giao dịch mô phỏng; kiểm tra vị thế và số dư trong **Danh mục**.
5. Dùng **Rủi ro** để yêu cầu phân tích cho mã được hỗ trợ. Phân tích cần Python dependencies và thông tin truy cập dữ liệu; phần giải thích AI và gửi email cần thêm `GROQ_API_KEY` và cấu hình SMTP.
6. Mở **Tin tức** để đọc tin; dịch tin cần `GROQ_API_KEY`.

## API

Backend là HTTP API tích hợp trong `server/`, không dùng Express. Các nhóm endpoint gồm `/api/*` cho tài khoản và danh mục, `/risk/jobs/*` cho tác vụ phân tích, `/news` cho tin tức, `/equities` cho danh sách mã, cùng các endpoint báo giá và biểu đồ. API yêu cầu đăng nhập cho các thao tác tài khoản và báo cáo.

Chưa có tài liệu Postman được công bố trong repository. Có thể dùng API cục bộ tại `http://localhost:8787`; với ứng dụng trên điện thoại, thay `localhost` bằng địa chỉ IPv4 của máy chạy backend.
