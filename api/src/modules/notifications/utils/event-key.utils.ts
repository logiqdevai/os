/** `tasks.task.assigned` → "Task assigned". */
export function humanizeEventKey(key: string) {
    const parts = key.split('.');
    const tail = parts.slice(-2).join(' ').replace(/_/g, ' ');
    return tail.charAt(0).toUpperCase() + tail.slice(1);
}
