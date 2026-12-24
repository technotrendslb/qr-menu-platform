export const PERMISSIONS = [
  { key: "dashboard", label: "Dashboard", detail: "View platform overview and customer activity." },
  { key: "customers", label: "Customers", detail: "Create and manage customer accounts." },
  { key: "pricing", label: "Pricing", detail: "Edit menu plans and public pricing." },
  { key: "payments", label: "Payments", detail: "Record renewals and review payment history." },
  { key: "expenses", label: "Expenses", detail: "Manage expenses and upcoming bills." },
  { key: "reports", label: "Reports", detail: "View financial and subscription reports." },
  { key: "requests", label: "Contact requests", detail: "View and manage website enquiries." },
  { key: "settings", label: "Settings", detail: "Manage email, branding and platform settings." },
];

export const canAccess = (user, permission) =>
  user?.role === "superadmin" || user?.role === "admin" || (user?.permissions || []).includes(permission);
