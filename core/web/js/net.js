// Kết nối tới host trên máy này (hoặc máy đang mở trang này) qua WebSocket.
export class Net {
  constructor(getHello) {
    this.getHello = getHello;
    this.handlers = {};
    this.ws = null;
    this.version = null;
    this.retry = 500;
    this.connected = false;
  }
  on(type, fn) { (this.handlers[type] ||= []).push(fn); return this; }
  emit(type, data) { for (const fn of this.handlers[type] || []) fn(data); }
  connect() {
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    const ws = new WebSocket(`${proto}://${location.host}/ws`);
    this.ws = ws;
    ws.onopen = () => {
      this.retry = 500;
      this.connected = true;
      this.send('hello', this.getHello());
      this.emit('open');
    };
    ws.onmessage = (e) => {
      let msg; try { msg = JSON.parse(e.data); } catch { return; }
      if (msg.type === 'welcome') {
        // lõi vừa được cập nhật -> tải lại giao diện mới
        if (this.version && msg.version !== this.version) { location.reload(); return; }
        this.version = msg.version;
      }
      this.emit(msg.type, msg);
    };
    ws.onclose = (e) => {
      this.connected = false;
      this.emit('close', e);
      if (e.code === 4001) return; // bị thay bởi tab khác
      setTimeout(() => this.connect(), this.retry);
      this.retry = Math.min(this.retry * 1.6, 5000);
    };
    ws.onerror = () => {};
  }
  send(type, data = {}) {
    if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify({ type, ...data }));
  }
}
