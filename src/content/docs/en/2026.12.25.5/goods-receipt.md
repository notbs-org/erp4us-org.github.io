---
title: Check a goods receipt
description: Book what arrived and find out how many pieces are still due after a partial delivery.
locale: en
slug: goods-receipt
translationKey: goods-receipt
order: 8
audience: user
help:
  id: inventory.goods-receipt.open
  anchor: open-quantity
---

Check the company and organization first. You need read access to purchase orders and stock reservations.

<a id="open-quantity"></a>

## How do I check the open quantity on a goods receipt?

Open Warehouses → Goods receipts and select the purchase order. Under Lines, compare Ordered with Received. Open is the quantity still due. This receipt counts only the selected booking.

**Example with synthetic data:** You ordered 10 pieces. Two deliveries of 3 and 4 pieces have been booked. The second receipt shows **4**, the total received is **7** and **3** are still open.

## Book a delivery

Open the purchase order under **Warehouses → Goods receipts** and choose **Book goods receipt**.

- **Up to 10 open lines:** The open quantity of each line is entered already. Change only what arrived differently. If only some of it came, **Partial delivery** empties all quantities and you enter what you counted.
- **11 or more open lines:** Nothing is entered, so that you do not book anything that is missing. Tick each line that arrived. If the whole delivery is complete, press the button for everything (**Alles da** in German) once. To find a certain line, use the search at the top with the article number, the name or the supplier’s number.

If the article already lies on a shelf, that shelf is proposed. The button for booking says how many pieces from how many lines you book.

## Check a discrepancy

Under **Receipts**, open the individual bookings and check the date, person and article. A supplier confirmation is not a receipt. If a delivery is missing, follow the purchase order link to review it before recording a receipt. Viewing the quantities here changes no stock.
