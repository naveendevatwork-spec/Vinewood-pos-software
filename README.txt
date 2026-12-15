================================================================================
                    VINEWOOD POS - PORTABLE WINDOWS EDITION
       Unified Entertainment, Cafe & Merchandise Point-of-Sale System
================================================================================

1. QUICK START (DOUBLE-CLICK TO RUN)
------------------------------------
To launch the complete VINEWOOD application on this Windows computer:
  1. Double-click "Start-VINEWOOD.bat".
  2. The script will automatically:
     - Check prerequisites (Node.js).
     - Start the background server on port 5000.
     - Verify API health.
     - Open your default web browser to: http://localhost:5000
  3. Log in with your staff or manager credentials.

To safely stop the application at any time:
  - Double-click "Stop-VINEWOOD.bat".


2. MOVING / INSTALLING ON ANOTHER WINDOWS COMPUTER
--------------------------------------------------
VINEWOOD POS is designed to be fully portable. You can copy the entire folder
(e.g., to a USB drive or another PC at C:\VINEWOOD or D:\vinewood-pos).

To set up on a new Windows computer:
  Step 1: Install Node.js LTS (v18 or higher) from https://nodejs.org/
          (Tick the checkbox to add Node.js and npm to system PATH).
  Step 2: Copy the "vinewood-pos" folder to any desired location on the target PC.
  Step 3: Double-click "Setup-VINEWOOD.bat".
          This will install dependencies and compile the production client bundle.
  Step 4: Double-click "Start-VINEWOOD.bat" to start using VINEWOOD POS.


3. DATABASE LOCATION, BACKUPS & DATA SAFETY
-------------------------------------------
All business data is stored locally in an embedded SQLite database.

Database File Location:
  server\data\vinewood.sqlite

What is stored here:
  - Customer & Member profiles, tiers, expiry dates, wallet, loyalty points.
  - All finalized bills, open orders, invoices, and payments.
  - Entertainment session history, gaming stations, rates, accessories.
  - Cafe menu categories, items, and linked modifiers.
  - Merchandise products, barcodes, stock counts, and sales.
  - Daily closing reports, shift logs, and audit logs.

How to create a Backup:
  1. Before making major changes or periodically at the end of each day,
     copy "server\data\vinewood.sqlite" to the "server\data\backups\" folder.
  2. Name it with the date (e.g., vinewood_backup_20261105.sqlite).

How to restore from a Backup:
  1. Close VINEWOOD by running "Stop-VINEWOOD.bat".
  2. Replace "server\data\vinewood.sqlite" with your desired backup file.
  3. Run "Start-VINEWOOD.bat".


4. CORE POS MODULES INCLUDED
----------------------------
* Entertainment POS / Live Sessions:
  - Multi-station live timers (PC Gaming, Console, Pool, VR, Racing Sims).
  - Rate tiers, pauses, station swaps, accessory add-ons, and split billing.

* Cafe POS:
  - Grid-based ordering, quick search, categorized menu.
  - Linked item-specific modifiers (Milk types, Sugar levels, Sizes, Add-ons).
  - Open Orders / Open Sessions: Save unfinished orders, restore, edit, settle,
    and remove from cashier slide without losing database records.
  - Kitchen Display System (KDS) integration.

* Merchandise POS:
  - Retail barcode scanning and catalog search.
  - Inventory tracking, product pricing, and discounts.
  - Open Orders / Open Sessions: Save pending sales, restore, edit, settle,
    and remove from cashier slide.

* Complete Member Profile & Spending Ledger:
  - Formatted playtime ("X Hours Y Minutes") from audited sessions.
  - Strict separation of Membership Purchase Fees from Eligible Purchase Spending.
  - Individual breakdowns for Entertainment, Cafe, and Merchandise spending.
  - Dynamic display based on plan privileges (playtime, wallet, loyalty, discount).
  - Unified chronological transaction history with one-click receipt preview.

* Billing, Invoicing & Receipts:
  - GST calculation (CGST + SGST), discounts, round-off, partial payments.
  - Thermal receipt printing (80mm / 58mm / A4) with QR codes.


5. SYSTEM REQUIREMENTS
----------------------
- Operating System: Windows 10, Windows 11, or Windows Server 2016+
- Runtime: Node.js v18 LTS or higher
- Memory: 2 GB RAM minimum (4 GB recommended)
- Disk Space: 500 MB free space
- Default Port: 5000 (configurable in server\src\config.js)


6. TECHNICAL SUPPORT & ARCHITECTURE
-----------------------------------
- Backend: Node.js + Express REST API (port 5000)
- Database: SQLite (server\data\vinewood.sqlite)
- Frontend: React + TypeScript + Tailwind CSS (bundled to client\dist)
- Static Server: Express automatically serves the production frontend at http://localhost:5000

================================================================================
                    VINEWOOD POS - DESIGNED FOR PRECISION
================================================================================
