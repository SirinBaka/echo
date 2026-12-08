export type Question = {
  key: string
  label: string
  kind: 'text' | 'textarea' | 'select' | 'radio' | 'checkbox'
  required?: boolean
  max?: number
  placeholder?: string
  options?: string[]
  initial?: string
  showWhen?: { key: string; value: string }
}

export type EmotionJar = {
  id: string
  slug: string
  name: string
  summary: string
  description: string
  intro: string
  color: string
  illustration: number
  category: string
  questions: Question[]
  notice?: string
}

// Câu hỏi và lựa chọn được đối chiếu với HTML của Tiệm Lọ Cảm Xúc.
export const jars: EmotionJar[] = [
  {
    id: 'talk', slug: 'dieu-chua-kip-noi', name: 'Điều chưa kịp nói', summary: 'Tâm sự & được lắng nghe',
    description: 'Viết ra những tâm tư, áp lực, nỗi buồn hoặc câu chuyện khó nói trực tiếp.',
    intro: 'Bạn có thể viết ra những điều đang giữ trong lòng. Mình sẽ lắng nghe.',
    color: 'blue', illustration: 0, category: 'Tâm sự',
    questions: [
      { key: 'message', label: 'Điều bạn muốn chia sẻ', kind: 'textarea', required: true, max: 2000, placeholder: 'Bạn đang cảm thấy thế nào? Điều gì khiến bạn bận tâm...' },
      { key: 'wish', label: 'Bạn mong muốn điều gì?', kind: 'radio', options: ['Chỉ muốn được lắng nghe', 'Mong muốn được phản hồi'], initial: 'Chỉ muốn được lắng nghe' },
      { key: 'anonymous', label: 'Gửi ẩn danh', kind: 'checkbox', initial: 'true' },
      { key: 'contact', label: 'Thông tin liên hệ (tùy chọn)', kind: 'text', max: 240, placeholder: 'Chỉ điền nếu bạn muốn được phản hồi', showWhen: { key: 'anonymous', value: 'false' } },
    ],
  },
  {
    id: 'view', slug: 'goc-nhin-cua-toi', name: 'Góc nhìn của tôi', summary: 'Góp ý & đề xuất',
    description: 'Phản ánh tình huống chưa phù hợp và đề xuất môi trường học đường tốt hơn.',
    intro: 'Mỗi góp ý chân thành đều có thể giúp môi trường học đường tốt hơn.',
    color: 'green', illustration: 1, category: 'Góp ý',
    questions: [
      { key: 'topic', label: 'Môi trường / tình huống bạn muốn góp ý', kind: 'text', required: true, max: 240, placeholder: 'Ví dụ: giao tiếp trong lớp, hoạt động trường...' },
      { key: 'message', label: 'Tình huống và cảm nhận của bạn', kind: 'textarea', required: true, max: 2000, placeholder: 'Điều gì đã xảy ra? Bạn cảm thấy thế nào?' },
      { key: 'suggestion', label: 'Bạn đề xuất thay đổi gì?', kind: 'textarea', max: 1000, placeholder: 'Một ý tưởng hoặc giải pháp bạn mong muốn...' },
    ],
    notice: 'Không dùng biểu mẫu này để công khai, xúc phạm hoặc chỉ trích cá nhân.',
  },
  {
    id: 'light', slug: 'anh-sang-nho', name: 'Ánh sáng nhỏ', summary: 'Lan tỏa điều tích cực',
    description: 'Gửi lời cảm ơn, kể một việc tốt và lan tỏa khoảnh khắc đáng nhớ.',
    intro: 'Hãy kể về một điều tử tế, một lời cảm ơn hoặc khoảnh khắc khiến bạn mỉm cười.',
    color: 'yellow', illustration: 2, category: 'Điều tích cực',
    questions: [
      { key: 'to', label: 'Bạn muốn gửi đến ai?', kind: 'text', max: 240, placeholder: 'Thầy cô, bạn bè hoặc một người đặc biệt...' },
      { key: 'message', label: 'Lời cảm ơn / câu chuyện của bạn', kind: 'textarea', required: true, max: 1500, placeholder: 'Một việc tốt, một kỷ niệm hoặc lời muốn nói...' },
      { key: 'public', label: 'Đồng ý chia sẻ nội dung tích cực này lên bảng cộng đồng sau khi được kiểm duyệt', kind: 'checkbox' },
    ],
  },
  {
    id: 'support', slug: 'tim-nguoi-dong-hanh', name: 'Tìm người đồng hành', summary: 'Kết nối & tư vấn',
    description: 'Đề nghị giáo viên hoặc người phụ trách liên hệ để cùng tháo gỡ khó khăn.',
    intro: 'Bạn không cần phải tự mình giải quyết mọi chuyện. Hãy cho biết cách bạn muốn được kết nối.',
    color: 'sand', illustration: 3, category: 'Kết nối',
    questions: [
      { key: 'person', label: 'Bạn muốn kết nối với ai?', kind: 'select', required: true, placeholder: 'Chọn người phụ trách', options: ['Giáo viên chủ nhiệm', 'Giáo viên tư vấn / tâm lý học đường', 'Người phụ trách công tác học sinh', 'Chưa biết – mong được hướng dẫn'] },
      { key: 'method', label: 'Hình thức trao đổi', kind: 'select', options: ['Trực tiếp', 'Qua kênh liên hệ riêng', 'Hình thức phù hợp do người phụ trách đề xuất'], initial: 'Trực tiếp' },
      { key: 'message', label: 'Điều bạn muốn người đồng hành biết trước', kind: 'textarea', required: true, max: 1500, placeholder: 'Bạn có thể chia sẻ ngắn gọn điều mình đang cần hỗ trợ...' },
      { key: 'contact', label: 'Cách liên hệ (tùy chọn)', kind: 'text', max: 240, placeholder: 'Email, số điện thoại hoặc lớp học nếu bạn muốn được liên hệ trực tiếp' },
    ],
    notice: 'Nếu có nguy cơ mất an toàn, hãy báo ngay cho người lớn đáng tin cậy ở gần bạn; không chờ biểu mẫu này.',
  },
  {
    id: 'card', slug: 'buu-thiep-diu-dang', name: 'Bưu thiếp dịu dàng', summary: 'Trao gửi yêu thương',
    description: 'Chọn một lời nhắn tích cực cho cảm xúc hiện tại hoặc gửi đến bạn bè.',
    intro: 'Một lời nhắn nhỏ dành cho bạn.', color: 'rose', illustration: 4, category: 'Bưu thiếp', questions: [],
  },
]
export const jarPath = (jar: EmotionJar) => '/jars/' + jar.slug

export const postcards = [
  // 1. Khi bạn mệt mỏi (10 câu)
  { tag: 'Khi bạn mệt mỏi', text: 'Hãy cho phép bản thân được nghỉ ngơi một chút, bởi dừng lại để hít thở không có nghĩa là bỏ cuộc.' },
  { tag: 'Khi bạn mệt mỏi', text: 'Đừng tự trách mình yếu đuối, vì ngay cả những ngôi sao sáng nhất cũng cần bóng tối để tỏa sáng.' },
  { tag: 'Khi bạn mệt mỏi', text: 'Hãy nhớ rằng bạn không cần phải gồng mình gánh vác cả thế giới trên đôi vai nhỏ bé ấy.' },
  { tag: 'Khi bạn mệt mỏi', text: 'Cứ trút hết những nặng nề vào ECHO, vì luôn có những người sẵn sàng lắng nghe và ôm lấy tâm hồn bạn.' },
  { tag: 'Khi bạn mệt mỏi', text: 'Khi bạn mệt mỏi, hãy nhìn lại chặng đường đã qua để thấy bạn đã kiên cường và nỗ lực đến nhường nào.' },
  { tag: 'Khi bạn mệt mỏi', text: 'Khi bạn mệt mỏi, hãy tạm gác lại những kỳ vọng của người khác và lắng nghe xem trái tim mình đang thực sự cần gì.' },
  { tag: 'Khi bạn mệt mỏi', text: 'Một giấc ngủ sâu hay một bản nhạc nhẹ đôi khi chính là liều thuốc chữa lành tốt nhất.' },
  { tag: 'Khi bạn mệt mỏi', text: 'Đừng vội ép bản thân phải chạy thật nhanh, chỉ cần hôm nay bạn không lùi bước đã là một chiến thắng.' },
  { tag: 'Khi bạn mệt mỏi', text: 'Hãy nhớ rằng cơn mưa nào rồi cũng sẽ tạnh, và bầu trời sau giông bão bao giờ cũng trong xanh hơn.' },
  { tag: 'Khi bạn mệt mỏi', text: 'Bạn hoàn toàn có quyền nói "hôm nay mình không ổn" mà không cần phải giấu giếm sau những nụ cười gượng gạo.' },

  // 2. Khi bạn áp lực (10 câu)
  { tag: 'Khi bạn áp lực', text: 'Hãy hít một hơi thật sâu và nhớ rằng bạn không cần phải hoàn hảo trong mắt tất cả mọi người.' },
  { tag: 'Khi bạn áp lực', text: 'Đừng so sánh tốc độ của mình với người khác, vì mỗi bông hoa đều có một mùa nở rộ riêng.' },
  { tag: 'Khi bạn áp lực', text: 'Hãy chia nhỏ ngọn núi trước mắt thành từng bước chân ngắn, bạn chỉ cần bước qua ngày hôm nay là đủ.' },
  { tag: 'Khi bạn áp lực', text: 'Hãy nhớ rằng điểm số hay thành tích chỉ là một cột mốc, không phải là thước đo giá trị con người bạn.' },
  { tag: 'Khi bạn áp lực', text: 'Hãy cứ thẳng thắn chia sẻ nỗi lo ấy với ECHO, bởi gánh nặng khi được nói ra sẽ vơi đi một nửa.' },
  { tag: 'Khi bạn áp lực', text: 'Hãy cho phép bản thân được sai và được học lại từ đầu, vì trưởng thành chưa bao giờ là con đường thẳng tắp.' },
  { tag: 'Khi bạn áp lực', text: 'Hãy tạm tắt bớt những tiếng ồn kỳ vọng xung quanh để lắng nghe nhịp thở bình yên của chính mình.' },
  { tag: 'Khi bạn áp lực', text: 'Đừng ôm đồm mọi thứ cùng một lúc, hãy làm tốt từng việc nhỏ nhất ngay trong tầm tay.' },
  { tag: 'Khi bạn áp lực', text: 'Hãy nhớ lại lý do khiến bạn bắt đầu để thấy mọi nỗ lực hiện tại đều xứng đáng.' },
  { tag: 'Khi bạn áp lực', text: 'Một vài phút nhắm mắt thư giãn không làm bạn tụt lại phía sau, mà giúp bạn có thêm sức để đi xa hơn.' },

  // 3. Khi bạn cô đơn (10 câu)
  { tag: 'Khi bạn cô đơn', text: 'Hãy nhớ rằng giữa thế giới rộng lớn này vẫn luôn có những tâm hồn đồng điệu đang chờ để lắng nghe câu chuyện của bạn.' },
  { tag: 'Khi bạn cô đơn', text: 'Đừng vội nghĩ mình bị bỏ lại phía sau, đôi khi khoảng lặng này chỉ là lúc bạn học cách làm bạn với chính mình.' },
  { tag: 'Khi bạn cô đơn', text: 'Hãy mở ECHO lên và gửi đi một lời nhắn, vì tiếng lòng của bạn chắc chắn sẽ nhận được sự hồi đáp ấm áp.' },
  { tag: 'Khi bạn cô đơn', text: 'Hãy tự ôm lấy bản thân thật chặt và nhắc nhở rằng bạn xứng đáng được yêu thương và thấu hiểu.' },
  { tag: 'Khi bạn cô đơn', text: 'Cảm giác lạc lõng giữa đám đông là điều rất bình thường, bạn không hề khác biệt hay lẻ loi một mình đâu.' },
  { tag: 'Khi bạn cô đơn', text: 'Hãy thử mở lòng chia sẻ một điều nhỏ bé với ai đó xung quanh, biết đâu họ cũng đang chờ một cái bắt tay từ bạn.' },
  { tag: 'Khi bạn cô đơn', text: 'Hãy biến khoảng thời gian một mình thành dịp để vỗ về tâm hồn bằng một cuốn sách hay hoặc một bản nhạc dịu êm.' },
  { tag: 'Khi bạn cô đơn', text: 'Đừng thu mình vào vỏ ốc quá lâu, ngoài kia vẫn có bạn bè, thầy cô và ECHO luôn sẵn sàng đồng hành cùng bạn.' },
  { tag: 'Khi bạn cô đơn', text: 'Hãy nhớ rằng sự hiện diện của bạn trên thế giới này đã là một mảnh ghép đặc biệt không thể thay thế.' },
  { tag: 'Khi bạn cô đơn', text: 'Nỗi buồn ấy không có nghĩa là không ai quan tâm đến bạn, mà chỉ là bạn chưa tìm đúng nơi để trút bầu tâm sự.' },

  // 4. Khi bạn mất tự tin (10 câu)
  { tag: 'Khi bạn mất tự tin', text: 'Hãy nhớ rằng một lần vấp ngã hay thất bại không thể xóa bỏ toàn bộ nỗ lực bạn đã tích lũy bấy lâu.' },
  { tag: 'Khi bạn mất tự tin', text: 'Hãy cho phép bản thân chậm lại một nhịp để nhìn lại những điều nhỏ bé mà bạn đã làm rất tốt trước đây.' },
  { tag: 'Khi bạn mất tự tin', text: 'Đừng vội đóng sập cánh cửa hy vọng, vì đôi khi ánh sáng chỉ xuất hiện ngay sau khúc cua tối nhất.' },
  { tag: 'Khi bạn mất tự tin', text: 'Gửi những hoài nghi ấy cho ECHO, để chúng mình nhắc bạn nhớ rằng bạn có nhiều khả năng hơn bạn nghĩ.' },
  { tag: 'Khi bạn mất tự tin', text: 'Hãy tin rằng mọi hạt giống nỗ lực bạn gieo xuống hôm nay đều đang âm thầm nảy mầm dưới lòng đất.' },
  { tag: 'Khi bạn mất tự tin', text: 'Đừng đánh giá cả hành trình dài của mình chỉ qua một ngày tồi tệ hay một kết quả chưa như ý.' },
  { tag: 'Khi bạn mất tự tin', text: 'Hãy tìm về bên những người thực sự thấu hiểu bạn, bởi sự đồng hành chân thành sẽ giúp bạn thắp lại ngọn lửa bên trong.' },
  { tag: 'Khi bạn mất tự tin', text: 'Hãy nhớ rằng ngay cả những người bạn ngưỡng mộ nhất cũng từng có lúc hoài nghi chính bản thân họ.' },
  { tag: 'Khi bạn mất tự tin', text: 'Bạn không cần phải nhìn thấy hết cả bậc thang, chỉ cần đủ can đảm để bước tiếp một bước nhỏ ngay dưới chân.' },
  { tag: 'Khi bạn mất tự tin', text: 'Hãy tạm rời xa những lời phán xét bên ngoài để lắng nghe giọng nói kiên cường vẫn luôn âm ỉ trong tim bạn.' },

  // 5. Khi bạn cần động lực (10 câu)
  { tag: 'Khi bạn cần động lực', text: 'Hãy coi khó khăn hiện tại như một bài kiểm tra nhỏ để bạn nhận ra sức bền đáng kinh ngạc của chính mình.' },
  { tag: 'Khi bạn cần động lực', text: 'Đừng quên rằng mỗi ngày mới thức dậy đều là một cơ hội nguyên vẹn để bạn bắt đầu lại từ đầu.' },
  { tag: 'Khi bạn cần động lực', text: 'Hãy trút bỏ nỗi sợ hãi ra khỏi lồng ngực, bởi bạn xứng đáng nhận được những điều tử tế và tốt đẹp phía trước.' },
  { tag: 'Khi bạn cần động lực', text: 'Hãy giữ lại dù chỉ một tia hy vọng mỏng manh nhất, vì chỉ cần còn hy vọng là bạn vẫn còn đường đi tiếp.' },
  { tag: 'Khi bạn cần động lực', text: 'Hãy nhớ rằng ECHO vẫn luôn tin vào bạn, tin vào sự tử tế và khả năng vượt qua giông bão của chính bạn.' },
  { tag: 'Khi bạn cần động lực', text: 'Hãy tin rằng những ngày căng thẳng nhất cũng chính là lúc nội lực bên trong bạn đang lớn lên từng ngày.' },
  { tag: 'Khi bạn cần động lực', text: 'Đừng ngại tìm kiếm sự giúp đỡ, vì biết mở lòng kết nối chính là biểu hiện của sự dũng cảm.' },
  { tag: 'Khi bạn cần động lực', text: 'Hãy nhớ rằng tương lai được tạo nên từ sự kiên trì mỗi ngày, chứ không phải từ một đêm thức trắng lo âu.' },
  { tag: 'Khi bạn cần động lực', text: 'Hãy nhìn về phía trước với lòng tin nhẹ nhõm: mọi nút thắt rồi sẽ có cách tháo gỡ, và bạn không bao giờ đơn độc.' },
  { tag: 'Khi bạn cần động lực', text: 'Hãy tin rằng những khó khăn hôm nay chỉ là bước đệm để phiên bản mạnh mẽ hơn của bạn xuất hiện vào ngày mai.' },

  // 6. Gửi một người bạn (10 câu)
  { tag: 'Gửi một người bạn', text: 'Cảm ơn cậu vì hôm nay đã kiên cường bước tiếp, dù có những lúc lòng nặng trĩu chẳng biết tỏ cùng ai.' },
  { tag: 'Gửi một người bạn', text: 'Nếu thế giới ngoài kia có làm cậu mệt mỏi quá, hãy ghé vào ECHO ngồi nghỉ một chút nhé, tụi mình luôn ở đây lắng nghe cậu.' },
  { tag: 'Gửi một người bạn', text: 'Cậu không cần phải gồng mình tỏ ra ổn trước mặt tất cả mọi người đâu, yếu đuối một chút cũng chẳng sao cả.' },
  { tag: 'Gửi một người bạn', text: 'Tớ biết cậu đang cố gắng rất nhiều, và từng nỗ lực thầm lặng ấy của cậu đều xứng đáng được trân trọng.' },
  { tag: 'Gửi một người bạn', text: 'Đừng giữ những nỗi buồn một mình nữa, bởi chỉ cần cậu mở lời, chắc chắn sẽ có người sẵn sàng san sẻ cùng cậu.' },
  { tag: 'Gửi một người bạn', text: 'Cậu là một phiên bản duy nhất và đặc biệt, đừng bao giờ tự ti chỉ vì mình khác với số đông ngoài kia.' },
  { tag: 'Gửi một người bạn', text: 'Nếu hôm nay cậu chưa tìm được lý do để mỉm cười, hãy cứ để ECHO giữ hộ cậu những muộn phiền này nhé.' },
  { tag: 'Gửi một người bạn', text: 'Mọi cơn bão rồi sẽ tan, mọi nút thắt rồi sẽ gỡ được, chỉ cần cậu đừng buông tay khỏi chính mình.' },
  { tag: 'Gửi một người bạn', text: 'Cảm ơn cậu đã xuất hiện và làm cho thanh xuân này trở nên ấm áp, ý nghĩa hơn bao giờ hết.' },
  { tag: 'Gửi một người bạn', text: 'Chỉ cần cậu cất tiếng, ECHO sẽ luôn hồi đáp bằng tất cả sự thấu hiểu và chân thành nhất!' },
]
