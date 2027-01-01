export const PermissionFlagFilterOptions = [
    { id: "all", label: "All keys" },
    { id: "sensitive", label: "Sensitive only" },
    { id: "held", label: "Ones you hold" },
    { id: "not_held", label: "Ones you don't hold" },
] as const;
