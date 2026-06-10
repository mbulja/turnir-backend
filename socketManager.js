let io = null;

exports.init = (ioInstance) => {
  io = ioInstance;

  io.on('connection', (socket) => {
    console.log(`🔌 Socket connected: ${socket.id}`);

    socket.on('join:match', ({ matchId }) => {
      if (matchId) {
        socket.join(`match:${matchId}`);
        console.log(`📥 Socket ${socket.id} joined room match:${matchId}`);
      }
    });

    socket.on('join:live-matches', () => {
      socket.join('live-matches');
    });

    socket.on('leave:match', ({ matchId }) => {
      if (matchId) socket.leave(`match:${matchId}`);
    });

    socket.on('disconnect', () => {
      console.log(`❌ Socket disconnected: ${socket.id}`);
    });
  });
};

exports.emitMatchUpdate = (matchId, data) => {
  if (io) {
    const room = `match:${matchId}`;
    const count = io.sockets.adapter.rooms.get(room)?.size ?? 0;
    console.log(`📡 Emitting match:update to room ${room} (${count} clients)`);
    io.to(room).emit('match:update', { matchId, ...data });
    io.to('live-matches').emit('matches:update', { matchId, ...data });
  }
};
