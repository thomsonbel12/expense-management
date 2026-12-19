import { describe, expect, it } from "vitest";
import { bankContent, internalTransferWord, parseSkipWords, readBankNotification } from "./notification";

describe("readBankNotification", () => {
  it.each([
    ["Số dư TK VCB 0011001234567 -50,000 VND lúc 19-12-2026 12:01:33. Số dư 1,234,000 VND. Ref MBVCB.123.ăn trưa", "expense", 50_000],
    ["TK 19031234567890\nSo tien: +12,500,000 VND\nSo du: 15,000,000 VND\nND: LUONG THANG 12", "income", 12_500_000],
    ["TK 07xxx567|GD: -1.200.000VND 19/12/26 12:00|SD: 3.400.000VND|ND: chuyen tien nha", "expense", 1_200_000],
    ["Bạn vừa thanh toán 45.000đ cho Highlands Coffee bằng ví MoMo.", "expense", 45_000],
    ["TK 123 +500000VND luc 10:00", "income", 500_000],
    ["Kính gửi Quý khách. Tài khoản: 0011xxx\nSố tiền giao dịch: 1,250,000 VND\nLoại giao dịch: Ghi nợ\nNội dung: thanh toan tien dien", "expense", 1_250_000],
    ["Dear customer, Account 19xxx has been credited. Amount: 3,000,000 VND. Description: hoan tien", "income", 3_000_000],
    ["Bạn đã nhận 200.000đ từ NGUYEN VAN A. Lời nhắn: tra tien com", "income", 200_000],
  ])("reads %s", (text, kind, amount) => {
    expect(readBankNotification(text)).toEqual({ kind, amount });
  });

  it.each([
    "Ma OTP cua Quy khach la 123456 cho giao dich 50,000 VND. Khong chia se ma nay.",
    "Ưu đãi tháng 12: giảm 50.000đ cho đơn từ 200.000đ khi thanh toán bằng thẻ!",
    "Số dư tài khoản của bạn là 1.000.000đ",
    "Chúc mừng sinh nhật quý khách",
    "Liên hệ +84912345678 để được hỗ trợ",
  ])("skips %s", (text) => {
    expect(readBankNotification(text)).toBeNull();
  });
});

describe("bankContent", () => {
  it("takes the transfer description", () => {
    expect(bankContent("TK 07xxx|GD: -1.200.000VND|SD: 3.400.000VND|ND: chuyen tien nha")).toBe("chuyen tien nha");
    expect(bankContent("So tien: +12,500,000 VND\nND: LUONG THANG 12\nSo du: 1")).toBe("LUONG THANG 12");
    expect(bankContent("Bạn vừa thanh toán 45.000đ")).toBeNull();
    expect(bankContent("Số tiền: 50,000 VND\nNội dung giao dịch: tien dien T12\nSố dư: 1")).toBe("tien dien T12");
    expect(bankContent("Số dư TK VCB 0011 -50,000 VND lúc 19-12-2026 12:01:33. Số dư 1,234,000 VND. Ref MBVCB.123.an trua")).toBe("MBVCB.123.an trua");
    expect(bankContent("Số dư TK VCB 1 -40,000 VND. Ref Ecom.EW2612.MOMO.0900000000.CashIn.82f0")).toBe("Qua MoMo (nạp ví hoặc thanh toán)");
    expect(bankContent("Số dư TK VCB 1 +10,000 VND. Ref Ecom.EW2612.MOMO.0900000000.CashOut.b845")).toBe("Rút từ MoMo về");
  });
});

describe("internal transfers", () => {
  const words = ["momo", "tiết kiệm", "NGUYEN VAN A"];
  it("matches without case or marks", () => {
    expect(internalTransferWord("GD: -500,000VND|ND: NAP TIEN VI MoMo 0909", words)).toBe("momo");
    expect(internalTransferWord("So tien: +5,000,000 VND\nND: tat toan TK TIET KIEM", words)).toBe("tiết kiệm");
    expect(internalTransferWord("GD: -1,000,000VND|ND: Nguyễn Văn A chuyen tien", words)).toBe("NGUYEN VAN A");
    expect(internalTransferWord("GD: -43,000VND|ND: com trua", words)).toBeNull();
    expect(internalTransferWord("GD: -43,000VND", ["", " "])).toBeNull();
  });
  it("reads the settings box", () => {
    expect(parseSkipWords("momo, Tiết  kiệm\nmomo;NGUYEN VAN A, x")).toEqual(["momo", "tiết kiệm", "nguyen van a"]);
  });
});
