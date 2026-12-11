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
    int s = socket(PF_CAN, SOCK_RAW, CAN_RAW);
    if (s < 0) {
        perror("Socket creation failed");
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
        perror("Bind failed");
        close(s);
        return 1;
    }

    uint16_t rpm_or_temp = 100;
    while (true) {
        struct can_frame frame{};
        frame.can_id = 0x200; // Sensor ECU ID
        frame.can_dlc = 2;
        frame.data[0] = static_cast<uint8_t>((rpm_or_temp >> 8) & 0xFF);
        frame.data[1] = static_cast<uint8_t>(rpm_or_temp & 0xFF);

        ssize_t nbytes = write(s, &frame, sizeof(struct can_frame));
        if (nbytes != sizeof(struct can_frame)) {
            perror("CAN write failed");
        } else {
            std::cout << "[SensorECU] Sent ID 0x200 val=" << rpm_or_temp << std::endl;
        }

        rpm_or_temp = (rpm_or_temp >= 500) ? 100 : rpm_or_temp + 5;
        sleep(1);
    }

    close(s);
    return 0;
}
