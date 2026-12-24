import { useEffect, useState } from "react";
import { requestAnalysis } from "../../api/risk";
import { stocks } from "../../../shared/instruments";

export function useRiskAnalysis(asset) {
  const [job, setJob] = useState(null);
  const [index, setIndex] = useState(null);

  const busy = job && !job.done;

  async function start() {
    setIndex(null);
    setJob({ message: "Đang gửi yêu cầu…" });
    try {
      setJob(await requestAnalysis(asset.id, "POST"));
    } catch (e) {
      setJob({ done: true, message: e.message });
    }
  }
  useEffect(() => {
    if (!job?.id || job.done) return;
    let active = true;
    const timer = setTimeout(
      () =>
        requestAnalysis(job.id, "GET")
          .then((data) => {
            if (active) setJob(data);
          })
          .catch(() => {
            if (active)
              setJob({
                ...job,
                done: true,
                message: "Mất kết nối. Yêu cầu có thể vẫn đang xử lý.",
              });
          }),
      1500,
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [job]);
  const supported = stocks.slice(0, 12).some((s) => s.id === asset.id);
  const [archive, setArchive] = useState(null);
  const [archiveMail, setArchiveMail] = useState();
  useEffect(() => {
    let active = true;
    if (supported)
      requestAnalysis("latest/" + asset.id, "GET")
        .then((data) => {
          if (active && data.report?.summary?.symbol === asset.id) {
            setArchive(data.report);
            setArchiveMail(data.mail);
          }
        })
        .catch(() => {});
    return () => {
      active = false;
    };
  }, [asset.id, supported]);
  const report = job?.report || (busy ? null : archive);
  const sessionDay = busy ? job.day : report?.summary?.day;
  const mail = job ? job.mail : archiveMail;
  const delivery = {
    sent: "Đã gửi báo cáo đến email tài khoản.",
    failed: "Chưa gửi được email. Bấm Tiến hành phân tích để thử lại.",
    unconfigured: "Báo cáo đã sẵn sàng. Máy chủ chưa cấu hình gửi email.",
    sending: "Đang gửi báo cáo qua email…",
  }[mail];
  return {
    job,
    index,
    setIndex,
    busy,
    start,
    supported,
    report,
    sessionDay,
    mail,
    delivery,
  };
}
