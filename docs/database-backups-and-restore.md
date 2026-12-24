# Database backups and restore

## Download a backup

- **Platform master database:** sign in to Super Admin, open **Settings**, then select **Download master database backup**.
- **Restaurant database:** sign in to that restaurant’s admin, open **Menu settings**, then select **Download restaurant database backup**.

Each download is a `.sql` file. The master file contains the platform customer directory, billing records, settings, and restaurant database registry. A restaurant file contains that restaurant’s database tables and rows. Uploaded menu images and other files are stored separately and are not included in SQL backups.

## Restore with XAMPP

1. Stop the platform backend so no one is writing to the databases during restore.
2. Keep a copy of the current databases before importing. Importing a backup drops and recreates each table included in that file.
3. Open **XAMPP Shell** and import the master backup first:

   ```bat
   C:\xampp\mysql\bin\mysql.exe -u root -p < "C:\Backups\qr-menu-platform-master-YYYYMMDDTHHmmssZ.sql"
   ```

4. Import each restaurant backup in the same way. Use the filename shown in your backup folder:

   ```bat
   C:\xampp\mysql\bin\mysql.exe -u root -p < "C:\Backups\restaurant-customer-slug-YYYYMMDDTHHmmssZ.sql"
   ```

5. Enter the MySQL root password when prompted, then restart the backend.

The SQL file selects its own database, so do not add a database name after `-p`. Use a MySQL account with permission to create databases and tables; the XAMPP `root` account is the usual local choice.

## Restore through phpMyAdmin

1. Stop the backend and open phpMyAdmin while MySQL is running.
2. Sign in with an account allowed to create databases and tables.
3. Choose **Import**, select the `.sql` file, and run the import. The file contains its database name and table definitions.
4. Import the master backup first, then the restaurant backup files, and restart the backend.

Master and restaurant backups should come from the same restore point. The master file stores restaurant database names and access records; restoring only one side from a different date can leave the platform directory and restaurant data out of sync.

Treat master backup files as secret: they contain platform and database access information. Keep them in a restricted location. Back up the configured uploads folder or Cloudflare R2 storage separately if you also need menu images and other uploaded files.
