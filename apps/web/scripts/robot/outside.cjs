/**
 * The end of the wire, for the robot's API: nothing it sends reaches another machine.
 *
 * A connection to any other host is refused, whatever asked for it. The one message that is
 * supposed to leave, a notification for the office's phones, is written to a file instead, so the
 * robot can press it.
 */
const { appendFileSync } = require("node:fs");
const Module = require("node:module");
const net = require("node:net");

const LOCAL = ["localhost", "127.0.0.1", "::1"];
const connect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...args) {
  const target = Array.isArray(args[0]) ? args[0][0] : args[0];
  const host = typeof target === "object" ? target.host : args[1];
  if (typeof host === "string" && !LOCAL.includes(host)) {
    this.destroy(new Error(`The robot does not let anything leave this machine: ${host}`));
    return this;
  }
  return connect.apply(this, args);
};

const load = Module._load;
Module._load = function (request, ...rest) {
  const loaded = load.call(this, request, ...rest);
  if (request !== "web-push") return loaded;
  return {
    ...loaded,
    sendNotification: (subscription, payload) => {
      appendFileSync(process.env.ROBOT_NOTIFICATIONS_FILE, `${payload}\n`);
      return Promise.resolve({ statusCode: 201 });
    },
  };
};
