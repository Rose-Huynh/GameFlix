export class ApiError extends Error {
    constructor(status, message, fields = {}) {
        super(message);
        this.status = status;
        this.fields = fields;
    }
}

export async function request(path, {method = "GET", token, body} = {}) {
    const headers = {Accept: "application/json"};
    if (token) headers.Authorization = `Bearer ${token}`;
    if (body) headers["Content-Type"] = "application/json";
    const response = await fetch(path, {method, headers, body: body && JSON.stringify(body)});
    if (response.status === 204) return;
    const payload = await response.json().catch(() => null);
    if (!response.ok) throw new ApiError(response.status, payload?.message || "The request could not be completed.", payload?.fields);
    return payload;
}
