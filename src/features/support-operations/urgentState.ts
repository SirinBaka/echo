export const urgentLabels={
  submitted:'Hệ thống đã nhận yêu cầu',awaiting_review:'Đang chờ giáo viên tiếp nhận',acknowledged:'Giáo viên đã tiếp nhận',
  in_progress:'Giáo viên đang xử lý',closed:'Đã đóng yêu cầu',cancelled:'Đã hủy yêu cầu',
}
export type UrgentStatus=keyof typeof urgentLabels
