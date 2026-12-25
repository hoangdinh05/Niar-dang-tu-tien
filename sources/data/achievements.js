import albumsData from './albums.js'
import labData from './lab.js'
import islandsData from './islands.js'

const hasServer = !!import.meta.env.VITE_SERVER_URL

// [ name, title, description, total, unique ]
const achievements = [
    [ 'landingLeave', 'Xuất sơn', 'Rời khỏi Sơn môn.', 1 ],
    [ 'areas', 'Vân du tứ hải', 'Đặt chân lên mọi hòn đảo.', islandsData.length, true ],
    [ 'projects', 'Đọc vạn quyển sách', 'Mở mọi album trong <strong>Tàng Kinh Các</strong>.', albumsData.length, true ],
    [ 'lab', 'Luyện đan sư', 'Xem mọi thử nghiệm trong <strong>Đan Phòng</strong>.', labData.filter(experiment => experiment.url).length, true ],
    [ 'whisper', 'Truyền âm nhập mật', 'Để lại một lời nhắn.', 1 ],
    [ 'suspensions', 'Kiếm vũ', 'Dùng các phím số để nghiêng kiếm.', 4 ],
    [ 'goHigh', 'Đăng thiên', 'Bay cao <strong>15 mét</strong>.', 15 ],
    [ 'fullDay', 'Quên cả thời gian', 'Ở lại trọn một ngày đêm.', 1 ],
    [ 'distanceDriven', 'Sơ học ngự kiếm', 'Bay được 1km.', 1 ],
    [ 'distanceDriven', 'Nhật hành thập lý', 'Bay được 10km.', 10 ],
    [ 'distanceDriven', 'Kiếm tiên', 'Bay được 100km.', 100 ],
    [ 'cataclysm', 'Thiên địa đại biến', 'Chứng kiến một trận đại biến.', 1 ],
    [ 'weatherSnow', 'Đạp tuyết vô ngân', 'Gặp một ngày tuyết rơi.', 1 ],
    [ 'weatherRain', 'Thính vũ', 'Gặp một ngày mưa.', 1 ],
    [ 'lightning', 'Độ kiếp', 'Bị sét đánh trúng.', 1 ],
    [ 'reset', 'Hồi quy bản nguyên', 'Đưa mọi thứ về như cũ.', 1 ],
    [ 'konami', 'Thượng thượng hạ hạ…', 'Phần còn lại bạn biết rồi đấy.', 1 ],
    [ 'debug', 'Khai thiên nhãn', 'Mở giao diện debug.', 1 ],
]

// Leave out what can't be achieved: empty islands and features needing the server
export default achievements.filter(([ name, title, description, total ]) =>
{
    if(!hasServer && [ 'whisper', 'cataclysm' ].includes(name))
        return false

    return total > 0
})
