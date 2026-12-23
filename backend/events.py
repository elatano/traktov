"""Canal de eventos en vivo (posición, ítem bajo el mouse) hacia el PC y el celular."""
import threading


class Bus:
    def __init__(self, keep=60):
        self._cond = threading.Condition()
        self._seq = 0
        self._events = []  # (seq, tipo, datos)
        self._keep = keep
        self.latest = {}   # último evento de cada tipo, para quien se conecta tarde

    def publish(self, kind, data):
        with self._cond:
            self._seq += 1
            self._events.append((self._seq, kind, data))
            del self._events[:-self._keep]
            self.latest[kind] = (self._seq, data)
            self._cond.notify_all()

    @property
    def seq(self):
        return self._seq

    def wait(self, after, timeout=15.0):
        with self._cond:
            self._cond.wait_for(lambda: self._seq > after, timeout)
            return [e for e in self._events if e[0] > after]


bus = Bus()
