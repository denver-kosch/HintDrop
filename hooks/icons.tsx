import Entypo from '@expo/vector-icons/Entypo';
import { FC } from 'react';

interface IconProps {
  color: string;
  size: number;
}

export const HomeIcon: FC<IconProps> = ({ color, size }) => <Entypo name="home" color={color} size={size} />;

export const ListIcon: FC<IconProps> = ({ color, size }) => <Entypo name="list" color={color} size={size} />;

export const SettingsIcon: FC<IconProps> = ({ color, size }) => <Entypo name="cog" color={color} size={size} />;

export const ViewIcon: FC<IconProps> = ({ color, size }) => <Entypo name="eye" color={color} size={size} />;

export const NotifIcon: FC<IconProps> = ({ color, size }) => <Entypo name="bell" color={color} size={size} />;

export const SearchIcon: FC<IconProps> = ({ color, size }) => <Entypo name="magnifying-glass" color={color} size={size} />;

export const WebIcon: FC<IconProps> = ({ color, size }) => <Entypo name="globe" color={color} size={size} />;

export const BackIcon: FC<IconProps> = ({ color, size }) => <Entypo name="chevron-left" color={color} size={size} />;

export const ForwardIcon: FC<IconProps> = ({ color, size }) => <Entypo name="chevron-right" color={color} size={size} />;

export const CloseIcon: FC<IconProps> = ({ color, size }) => <Entypo name="cross" color={color} size={size} />;

export const AddIcon: FC<IconProps> = ({ color, size }) => <Entypo name="plus" color={color} size={size} />;

export const ProfileIcon: FC<IconProps> = ({ color, size }) => <Entypo name="user" color={color} size={size} />;

export const TrashIcon: FC<IconProps> = ({ color, size }) => <Entypo name="trash" color={color} size={size} />;