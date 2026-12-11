#include <chrono>
#include <cstdint>
#include <cstring>
#include <iostream>
#include <net/if.h>
#include <sys/ioctl.h>
#include <sys/socket.h>
#include <linux/can.h>
#include <linux/can/raw.h>
#include <unistd.h>

int main() {
    const char* ifname = "vcan0";
    int s = socket(PF_CAN, SOCK_RAW | SOCK_NONBLOCK, CAN_RAW);
    if (s < 0) {
        perror("BrakeECU socket failed");
        return 1;
    }

    struct ifreq ifr;
    std::strncpy(ifr.ifr_name, ifname, IFNAMSIZ - 1);
    ifr.ifr_name[IFNAMSIZ - 1] = '\0';
    if (ioctl(s, SIOCGIFINDEX, &ifr) < 0) {
        perror("SIOCGIFINDEX failed");
        close(s);
        return 1;
    }

    struct sockaddr_can addr{};
    addr.can_family = AF_CAN;
    addr.can_ifindex = ifr.ifr_ifindex;

    if (bind(s, reinterpret_cast<struct sockaddr*>(&addr), sizeof(addr)) < 0) {
        perror("BrakeECU bind failed");
        close(s);
        return 1;
    }

    uint16_t latest_sensor = 0;
    auto last_sensor_time = std::chrono::steady_clock::now();

    while (true) {
        struct can_frame rx{};
        while (read(s, &rx, sizeof(struct can_frame)) == sizeof(struct can_frame)) {
            if (rx.can_id == 0x200 && rx.can_dlc >= 2) {
                latest_sensor = static_cast<uint16_t>((rx.data[0] << 8) | rx.data[1]);
                last_sensor_time = std::chrono::steady_clock::now();
            }
        }

        auto now = std::chrono::steady_clock::now();
        auto age_ms = std::chrono::duration_cast<std::chrono::milliseconds>(now - last_sensor_time).count();

        uint8_t status = 0x00; // 0 = OK, 1 = STALE_SIGNAL, 2 = IMPLAUSIBLE_VAL
        if (age_ms > 2500) status = 0x01;
        else if (latest_sensor > 450) status = 0x02;

        uint8_t brake_force = (status != 0x00) ? 40 : 10;

        struct can_frame tx{};
        tx.can_id = 0x300;
        tx.can_dlc = 2;
        tx.data[0] = status;
        tx.data[1] = brake_force;

        write(s, &tx, sizeof(struct can_frame));
        std::cout << "[BrakeECU] ID 0x300 status=" << static_cast<int>(status)
                  << " brake_force=" << static_cast<int>(brake_force) << "%" << std::endl;

        usleep(500000);
    }

    close(s);
    return 0;
}
