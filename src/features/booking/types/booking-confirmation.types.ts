export interface BookingConfirmation {
  sellerId: string;
  productId: string;
  scheduleId?: string;
  date: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  productPrice: number;
  additionalFee: number;
  discountAmount: number;
  totalAmount: number;
}
