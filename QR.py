### QR 코드 생성기

import qrcode

myQR = qrcode.make("https://unit3.bssmbc.com")
myQR.save("unit3.png")